using Microsoft.Extensions.Options;
using RestApi.Setup;
using RestApi.Users.Authorization;


var builder = WebApplication.CreateBuilder(args);



builder.AddData();
builder.AddCloudinary();
builder.AddProductsModule();
builder.AddProductVariantsModule();
builder.AddProductImagesModule();
builder.AddInventoriesModule();
builder.AddCartsModule();
builder.AddCouponsModule();
builder.AddOrdersModule();
builder.AddPaymentsModule();
builder.AddShipmentsModule();
builder.AddReviewsModule();
builder.AddWishlistsModule();
builder.AddCategoriesModule();
builder.AddUsersModule();
builder.AddAuth();
builder.AddApiPipeline();

builder.Services.AddControllers();

builder.AddOpenApiDocs();

var app = builder.Build();

// ValidateOnStart alone runs when the host starts, which is after the migration
// below. A host that is going to refuse its settings must not touch the database.
app.Services.GetRequiredService<IStartupValidator>().Validate();

app.UseApiPipeline();

app.MapApiDocs();

app.MapControllers();

app.EnableAutoMigration();
app.SeedCatalog();



app.Run();