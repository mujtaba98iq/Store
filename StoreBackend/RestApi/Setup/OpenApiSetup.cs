using Microsoft.AspNetCore.Authorization;
using Microsoft.OpenApi;
using Scalar.AspNetCore;

namespace RestApi.Setup;

public static class OpenApiSetup
{
    private const string BearerSchemeName = "Bearer";

    public static WebApplicationBuilder AddOpenApiDocs(this WebApplicationBuilder builder)
    {
        builder.Services.AddOpenApi(options =>
        {
            options.AddDocumentTransformer((document, _, _) =>
            {
                document.Components ??= new OpenApiComponents();
                document.Components.SecuritySchemes ??= new Dictionary<string, IOpenApiSecurityScheme>();
                document.Components.SecuritySchemes[BearerSchemeName] = new OpenApiSecurityScheme
                {
                    Type = SecuritySchemeType.Http,
                    Scheme = "bearer",
                    BearerFormat = "JWT",
                    In = ParameterLocation.Header,
                    Description = "Paste the access token returned by POST /api/Auth/login. The \"Bearer\" prefix is added automatically."
                };

                return Task.CompletedTask;
            });

            options.AddOperationTransformer((operation, context, _) =>
            {
                var metadata = context.Description.ActionDescriptor.EndpointMetadata;
                bool requiresAuth = metadata.OfType<IAuthorizeData>().Any()
                                    && !metadata.OfType<IAllowAnonymous>().Any();

                if (requiresAuth)
                {
                    operation.Security =
                    [
                        new OpenApiSecurityRequirement
                        {
                            [new OpenApiSecuritySchemeReference(BearerSchemeName, context.Document)] = []
                        }
                    ];
                }

                return Task.CompletedTask;
            });
        });

        return builder;
    }

    /// <summary>
    /// The OpenAPI document and the Scalar UI, in Development and Staging only. They
    /// lay out the whole API, admin routes included. Everywhere else neither route
    /// exists; docs/api is the reference there. Only in Development does the UI keep
    /// the bearer token in the browser between visits.
    /// </summary>
    public static WebApplication MapApiDocs(this WebApplication app)
    {
        // Named one by one: an environment nobody thought of gets no docs.
        if (!(app.Environment.IsDevelopment() || app.Environment.IsStaging()))
        {
            return app;
        }

        app.MapOpenApi();

        app.MapScalarApiReference(options =>
        {
            options.AddPreferredSecuritySchemes(BearerSchemeName);

            if (app.Environment.IsDevelopment())
            {
                options.EnablePersistentAuthentication();
            }
        });

        return app;
    }
}
