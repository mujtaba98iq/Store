using System.Net;
using System.Net.Sockets;
using Microsoft.AspNetCore.HttpOverrides;

namespace RestApi.Setup;

/// <summary>
/// Which reverse proxy may say who the client is. The addresses come from
/// <c>ForwardedHeaders:KnownProxies</c> (as environment variables,
/// <c>ForwardedHeaders__KnownProxies__0</c>, <c>__1</c>, ...). With none configured
/// nothing is trusted and the client is whoever opened the connection.
/// </summary>
public static class ForwardedHeadersSetup
{
    public const string KnownProxiesKey = "ForwardedHeaders:KnownProxies";

    public static WebApplicationBuilder AddTrustedProxies(this WebApplicationBuilder builder)
    {
        // Read now rather than on first use, so a bad value stops the start-up.
        var proxies = ReadProxies(builder.Configuration);

        builder.Services.Configure<ForwardedHeadersOptions>(options =>
        {
            // Switched off outright when there is no proxy: the middleware reads two
            // empty trust lists as "trust every caller", not "trust nobody".
            options.ForwardedHeaders = proxies.Count == 0
                ? ForwardedHeaders.None
                : ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;

            // One proxy, so only the entry it appended itself. The ones to its left
            // are whatever the client chose to send.
            options.ForwardLimit = 1;

            // The defaults trust loopback.
            options.KnownIPNetworks.Clear();
            options.KnownProxies.Clear();

            foreach (var proxy in proxies)
            {
                options.KnownProxies.Add(proxy);
            }
        });

        return builder;
    }

    private static List<IPAddress> ReadProxies(IConfiguration configuration)
    {
        var section = configuration.GetSection(KnownProxiesKey);

        // A single value where a list belongs would otherwise be silently ignored.
        if (!string.IsNullOrEmpty(section.Value))
        {
            throw new InvalidOperationException(
                $"'{KnownProxiesKey}' must be a list: set '{KnownProxiesKey}:0', not '{KnownProxiesKey}'.");
        }

        return section.GetChildren().Select(Parse).ToList();
    }

    private static IPAddress Parse(IConfigurationSection entry)
    {
        var text = entry.Value?.Trim();

        if (IPAddress.TryParse(text, out var address))
        {
            // A dual-stack socket reports an IPv4 peer as ::ffff:a.b.c.d, and the
            // middleware matches that against the IPv4 entry, not the other way round.
            if (address.IsIPv4MappedToIPv6)
            {
                return address.MapToIPv4();
            }

            // TryParse reads "010.0.0.2" as octal (8.0.0.2), "0x0a.0.0.2" as hex and
            // "10.2" as shorthand. Any of those would trust an address nobody meant to,
            // so IPv4 has to be written the one usual way.
            if (address.AddressFamily != AddressFamily.InterNetwork || address.ToString() == text)
            {
                return address;
            }
        }

        throw new InvalidOperationException(
            $"'{entry.Path}' is not an IP address written in full: '{entry.Value}'.");
    }
}
