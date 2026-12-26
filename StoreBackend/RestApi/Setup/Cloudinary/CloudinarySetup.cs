using Domain.Storage;
using RestApi.Configration;

namespace RestApi.Setup;

public static class CloudinarySetup
{
    public static WebApplicationBuilder AddCloudinary(this WebApplicationBuilder builder)
    {
        builder.Services.AddOptions<CloudinarySettings>()
            .Bind(builder.Configuration.GetSection(ConfigurationKeys.CloudinarySection))
            .Validate(settings => !string.IsNullOrWhiteSpace(settings.CloudName), "Cloudinary:CloudName is missing.")
            .Validate(settings => !string.IsNullOrWhiteSpace(settings.ApiKey), "Cloudinary:ApiKey is missing.")
            .Validate(settings => !string.IsNullOrWhiteSpace(settings.ApiSecret), "Cloudinary:ApiSecret is missing.")
            .ValidateOnStart();
        builder.Services.AddSingleton<IImageStorageService, CloudinaryImageStorageService>();

        return builder;
    }
}
