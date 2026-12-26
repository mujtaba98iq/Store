using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Npgsql;
using RestApi.ErrorHandling;

namespace RestApi.Test.ErrorHandling;

/// <summary>
/// What a caller is told when the database refuses a write, and what only the log
/// is told. No database stands behind these: the exceptions are built by hand.
/// </summary>
public class DatabaseConflictHandlingTests
{
    private const string StoreStateMessage =
        "The request conflicts with the current state of the store. Please try again.";

    private const string StoreBusyMessage =
        "The store was busy with a conflicting request. Please try again.";

    private const string StaleRecordMessage =
        "This record was changed by someone else. Reload it and try again.";

    private const string UnexpectedMessage = "An unexpected error occurred.";

    // Stand-ins for the schema and SQL details a PostgresException carries.
    private const string ServerText = "marker_server_text INSERT INTO marker_sql";
    private const string DetailText = "marker_detail";
    private const string TableName = "marker_table";
    private const string ColumnName = "marker_column";
    private const string ConstraintName = "marker_constraint";

    private readonly CapturingLogger logger = new();

    private static PostgresException Postgres(string sqlState) =>
        new(
            ServerText,
            "ERROR",
            "ERROR",
            sqlState,
            detail: DetailText,
            tableName: TableName,
            columnName: ColumnName,
            constraintName: ConstraintName);

    private static DbUpdateException Saving(Exception? inner) =>
        new("marker_ef_message", inner);

    private async Task<(int Status, string Body, IHeaderDictionary Headers)> Handle(Exception exception)
    {
        var context = new DefaultHttpContext();
        context.Request.Method = "POST";
        context.Request.Path = "/api/orders";
        context.Response.Body = new MemoryStream();

        var handler = new GlobalExceptionHandler(logger);
        Assert.True(await handler.TryHandleAsync(context, exception, CancellationToken.None));

        context.Response.Body.Seek(0, SeekOrigin.Begin);
        var body = await new StreamReader(context.Response.Body, Encoding.UTF8).ReadToEndAsync();
        return (context.Response.StatusCode, body, context.Response.Headers);
    }

    /// <summary>The body must be the fixed sentence and nothing besides.</summary>
    private static void AssertOnlyMessage(string expected, string body)
    {
        var property = Assert.Single(JsonDocument.Parse(body).RootElement.EnumerateObject());
        Assert.Equal("message", property.Name);
        Assert.Equal(expected, property.Value.GetString());
        Assert.DoesNotContain("marker_", body);
    }

    private async Task AssertConflict(Exception exception, string expected)
    {
        var (status, body, headers) = await Handle(exception);

        Assert.Equal(StatusCodes.Status409Conflict, status);
        AssertOnlyMessage(expected, body);
        Assert.False(headers.ContainsKey(GlobalExceptionHandler.TraceHeader));
    }

    private async Task AssertFault(Exception exception)
    {
        var (status, body, headers) = await Handle(exception);

        Assert.Equal(StatusCodes.Status500InternalServerError, status);
        AssertOnlyMessage(UnexpectedMessage, body);
        Assert.NotEmpty(headers[GlobalExceptionHandler.TraceHeader].ToString());
        Assert.Equal(LogLevel.Error, Assert.Single(logger.Entries).Level);
    }

    public static TheoryData<string, string> Conflicts => new()
    {
        { "23505", StoreStateMessage },
        { "23514", StoreStateMessage },
        { "40001", StoreBusyMessage },
        { "40P01", StoreBusyMessage },
    };

    [Theory]
    [MemberData(nameof(Conflicts))]
    public Task Answers_a_bare_database_conflict_with_409(string sqlState, string expected) =>
        AssertConflict(Postgres(sqlState), expected);

    [Theory]
    [MemberData(nameof(Conflicts))]
    public Task Answers_a_database_conflict_raised_while_saving_with_409(string sqlState, string expected) =>
        AssertConflict(Saving(Postgres(sqlState)), expected);

    /// <summary>
    /// The provider's own execution strategy wraps what it judges transient - a
    /// serialization failure or a deadlock - in an InvalidOperationException, so
    /// this runs each conflict through the real strategy. Nothing is connected to.
    /// </summary>
    [Theory]
    [MemberData(nameof(Conflicts))]
    public async Task Answers_a_conflict_as_the_execution_strategy_delivers_it_with_409(
        string sqlState,
        string expected)
    {
        foreach (var raised in new Exception[] { Postgres(sqlState), Saving(Postgres(sqlState)) })
        {
            await AssertConflict(AsDelivered(raised), expected);
        }
    }

    /// <summary>What the provider's execution strategy throws when an operation raises this.</summary>
    private static Exception AsDelivered(Exception raised)
    {
        using var database = new DbContext(
            new DbContextOptionsBuilder().UseNpgsql("Host=unused").Options);
        var strategy = database.Database.CreateExecutionStrategy();

        return Assert.ThrowsAny<Exception>(() => strategy.Execute<int>(() => throw raised));
    }

    [Fact]
    public Task Answers_a_record_changed_by_someone_else_with_409() =>
        AssertConflict(new DbUpdateConcurrencyException("marker_ef_message"), StaleRecordMessage);

    [Fact]
    public Task Prefers_the_stale_record_sentence_over_the_inner_database_error() =>
        AssertConflict(
            new DbUpdateConcurrencyException("marker_ef_message", Postgres("40001")),
            StaleRecordMessage);

    [Theory]
    [InlineData("08006")] // connection failure
    [InlineData("23503")] // foreign key violation
    [InlineData("42P01")] // undefined table
    public async Task Answers_any_other_database_error_with_500(string sqlState)
    {
        foreach (var raised in new Exception[] { Postgres(sqlState), Saving(Postgres(sqlState)) })
        {
            // As raised, and again as the execution strategy hands it on: a
            // connection failure is transient, so it arrives wrapped as well.
            foreach (var exception in new[] { raised, AsDelivered(raised) })
            {
                logger.Entries.Clear();
                await AssertFault(exception);
            }
        }
    }

    [Fact]
    public Task Answers_a_failed_save_with_no_cause_with_500() => AssertFault(Saving(null));

    [Fact]
    public Task Answers_an_invalid_operation_with_no_database_cause_with_500() =>
        AssertFault(new InvalidOperationException("marker_bug"));

    /// <summary>Only the wrappers EF itself adds are looked through.</summary>
    [Fact]
    public Task Does_not_look_inside_an_aggregate_exception() =>
        AssertFault(new AggregateException(Saving(Postgres("23505"))));

    [Theory]
    [MemberData(nameof(Conflicts))]
    public async Task Warns_with_the_state_constraint_and_table_of_a_conflict(string sqlState, string _)
    {
        await Handle(Saving(Postgres(sqlState)));

        var entry = Assert.Single(logger.Entries);
        Assert.Equal(LogLevel.Warning, entry.Level);
        Assert.Contains(sqlState, entry.Message);
        Assert.Contains(ConstraintName, entry.Message);
        Assert.Contains(TableName, entry.Message);

        // The server's detail can quote row values, so it stays out of this line.
        Assert.DoesNotContain(DetailText, entry.Message);
    }

    private sealed class CapturingLogger : ILogger<GlobalExceptionHandler>
    {
        public List<(LogLevel Level, string Message)> Entries { get; } = [];

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel,
            EventId eventId,
            TState state,
            Exception? exception,
            Func<TState, Exception?, string> formatter) =>
            Entries.Add((logLevel, formatter(state, exception)));
    }
}
