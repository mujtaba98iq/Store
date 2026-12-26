using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Mvc.ActionConstraints;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using RestApi.Users.Controllers;

namespace RestApi.Test.Users;

/// <summary>
/// Who can reach each controller endpoint, written out in full. A failure here means
/// access changed or an endpoint appeared: update the list only if that was meant.
/// </summary>
/// <remarks>
/// Each line carries every attribute that applies to the action, its controller's
/// included. ASP.NET requires all of them, so <c>Roles=Admin + Roles=User,Admin</c> is
/// Admin only; <c>Anonymous</c> overrides the rest; <c>OPEN</c> has no attribute at all.
/// </remarks>
public class EndpointAccessSnapshotTests
{
    private static readonly string[] Expected =
    [
        "Auth.Login POST api/Auth/login -> OPEN",
        "Auth.Logout POST api/Auth/logout -> OPEN",
        "Auth.Refresh POST api/Auth/refresh -> OPEN",
        "AuthTest.Test GET api/AuthTest/test-auth -> SignedIn",
        "Carts.AddItem POST api/Carts/me/items -> Roles=User,Admin",
        "Carts.Clear DELETE api/Carts/me/items -> Roles=User,Admin",
        "Carts.GetAll GET api/Carts -> Roles=Admin + Roles=User,Admin",
        "Carts.GetById GET api/Carts/{id:guid} -> Roles=User,Admin",
        "Carts.GetMine GET api/Carts/me -> Roles=User,Admin",
        "Carts.RemoveItem DELETE api/Carts/me/items/{cartItemId:guid} -> Roles=User,Admin",
        "Carts.UpdateItem PATCH api/Carts/me/items/{cartItemId:guid} -> Roles=User,Admin",
        "Categories.Create POST api/Categories -> Roles=Admin",
        "Categories.Delete DELETE api/Categories/{categoryId} -> Roles=Admin",
        "Categories.GetAll GET api/Categories -> Anonymous + Roles=Admin",
        "Categories.GetById GET api/Categories/{id} -> Anonymous + Roles=Admin",
        "Categories.Update PATCH api/Categories/{categoryId} -> Roles=Admin",
        "Coupons.Create POST api/Coupons -> Roles=Admin",
        "Coupons.GetAll GET api/Coupons -> Roles=Admin",
        "Coupons.GetByCode GET api/Coupons/code/{code} -> Roles=Admin",
        "Coupons.GetById GET api/Coupons/{id:guid} -> Roles=Admin",
        "Coupons.Preview POST api/Coupons/preview -> Roles=User,Admin",
        "Coupons.Update PATCH api/Coupons/{id:guid} -> Roles=Admin",
        "Health.Get GET api/Health -> OPEN",
        "Inventories.Create POST api/Inventories -> Roles=Admin",
        "Inventories.Delete DELETE api/Inventories/{inventoryId} -> Roles=Admin",
        "Inventories.GetAll GET api/Inventories -> Roles=Admin + Roles=User,Admin",
        "Inventories.GetById GET api/Inventories/{id} -> Roles=Admin + Roles=User,Admin",
        "Inventories.GetByProductVariantId GET api/Inventories/product-variant/{productVariantId} -> Roles=Admin + Roles=User,Admin",
        "Inventories.Update PATCH api/Inventories/{inventoryId} -> Roles=Admin",
        "Orders.Cancel POST api/Orders/{id:guid}/cancel -> Roles=User,Admin",
        "Orders.Checkout POST api/Orders/checkout -> Roles=User,Admin",
        "Orders.GetAll GET api/Orders -> Roles=Admin + Roles=User,Admin",
        "Orders.GetById GET api/Orders/{id:guid} -> Roles=User,Admin",
        "Orders.GetMine GET api/Orders/me -> Roles=User,Admin",
        "Orders.UpdateStatus PATCH api/Orders/{id:guid}/status -> Roles=Admin + Roles=User,Admin",
        "Payments.GetAll GET api/Payments -> Roles=Admin + Roles=User,Admin",
        "Payments.GetById GET api/Payments/{id:guid} -> Roles=User,Admin",
        "Payments.GetByOrderId GET api/Payments/order/{orderId:guid} -> Roles=User,Admin",
        "Payments.GetMine GET api/Payments/me -> Roles=User,Admin",
        "Payments.Record POST api/Payments -> Roles=User,Admin",
        "Payments.UpdateStatus PATCH api/Payments/{id:guid}/status -> Roles=Admin + Roles=User,Admin",
        "ProductImages.Create POST api/ProductImages -> Roles=Admin",
        "ProductImages.GetAll GET api/ProductImages -> Roles=Admin + Roles=User,Admin",
        "ProductImages.GetById GET api/ProductImages/{id} -> Roles=Admin + Roles=User,Admin",
        "ProductImages.Update PATCH api/ProductImages/{productImageId} -> Roles=Admin",
        "ProductVariants.Create POST api/ProductVariants -> Roles=Admin",
        "ProductVariants.Delete DELETE api/ProductVariants/{productVariantId} -> Roles=Admin",
        "ProductVariants.GetAll GET api/ProductVariants -> Roles=Admin + Roles=User,Admin",
        "ProductVariants.GetById GET api/ProductVariants/{id} -> Roles=Admin + Roles=User,Admin",
        "ProductVariants.Update PATCH api/ProductVariants/{productVariantId} -> Roles=Admin",
        "Products.Create POST api/Products -> Roles=Admin",
        "Products.GetAll GET api/Products -> Anonymous + Roles=Admin",
        "Products.GetById GET api/Products/{id} -> Anonymous + Roles=Admin",
        "Products.Update PATCH api/Products/{productId} -> Roles=Admin",
        "Reviews.Create POST api/Reviews -> Roles=User,Admin",
        "Reviews.GetAll GET api/Reviews -> Roles=Admin + Roles=User,Admin",
        "Reviews.GetById GET api/Reviews/{id:guid} -> Roles=User,Admin",
        "Reviews.GetByProductId GET api/Reviews/product/{productId:guid} -> Roles=User,Admin",
        "Reviews.GetMine GET api/Reviews/me -> Roles=User,Admin",
        "Reviews.SetApproval PATCH api/Reviews/{id:guid}/approval -> Roles=Admin + Roles=User,Admin",
        "Reviews.Update PATCH api/Reviews/{id:guid} -> Roles=User,Admin",
        "Shipments.Create POST api/Shipments -> Roles=Admin + Roles=User,Admin",
        "Shipments.GetAll GET api/Shipments -> Roles=Admin + Roles=User,Admin",
        "Shipments.GetById GET api/Shipments/{id:guid} -> Roles=User,Admin",
        "Shipments.GetByOrderId GET api/Shipments/order/{orderId:guid} -> Roles=User,Admin",
        "Shipments.GetMine GET api/Shipments/me -> Roles=User,Admin",
        "Shipments.Update PATCH api/Shipments/{id:guid} -> Roles=Admin + Roles=User,Admin",
        "Shipments.UpdateStatus PATCH api/Shipments/{id:guid}/status -> Roles=Admin + Roles=User,Admin",
        "Users.Create POST api/Users -> Roles=Admin",
        "Users.Delete DELETE api/Users/{userId} -> Roles=Admin",
        "Users.GetAll GET api/Users -> Roles=Admin",
        "Users.GetById GET api/Users/{id} -> Roles=User,Admin",
        "Users.Update PATCH api/Users/{userId} -> Roles=Admin",
        "Wishlist.Add POST api/Wishlist -> Roles=User,Admin",
        "Wishlist.Clear DELETE api/Wishlist/me -> Roles=User,Admin",
        "Wishlist.GetAll GET api/Wishlist -> Roles=Admin + Roles=User,Admin",
        "Wishlist.GetById GET api/Wishlist/{id:guid} -> Roles=User,Admin",
        "Wishlist.GetMine GET api/Wishlist/me -> Roles=User,Admin",
        "Wishlist.GetMineByProductId GET api/Wishlist/me/products/{productId:guid} -> Roles=User,Admin",
        "Wishlist.Remove DELETE api/Wishlist/{id:guid} -> Roles=User,Admin",
        "Wishlist.RemoveProduct DELETE api/Wishlist/products/{productId:guid} -> Roles=User,Admin",
    ];

    [Fact]
    public void Every_endpoint_is_reachable_by_exactly_the_callers_listed()
    {
        var actual = Describe();
        var expected = Expected.Order(StringComparer.Ordinal).ToList();

        // Reported as the two differences, which names the endpoint that moved.
        Assert.Equal(
            (Unlisted: "", Missing: ""),
            (Unlisted: Surplus(actual, expected), Missing: Surplus(expected, actual)));
    }

    private static string Surplus(List<string> from, List<string> over) =>
        string.Join('\n', from.Except(over));

    private static List<string> Describe()
    {
        var builder = WebApplication.CreateBuilder(new WebApplicationOptions { EnvironmentName = "Testing" });
        builder.Services.AddControllers().AddApplicationPart(typeof(UsersController).Assembly);

        // Only built to ask MVC what it would serve; nothing is started or called.
        using var app = builder.Build();

        return app.Services.GetRequiredService<IActionDescriptorCollectionProvider>()
            .ActionDescriptors.Items
            .Cast<ControllerActionDescriptor>()
            .Select(Line)
            .Order(StringComparer.Ordinal)
            .ToList();
    }

    private static string Line(ControllerActionDescriptor action)
    {
        var verbs = action.ActionConstraints?.OfType<HttpMethodActionConstraint>()
            .SelectMany(constraint => constraint.HttpMethods) ?? [];

        var access = action.EndpointMetadata
            .Select(item => item switch
            {
                AllowAnonymousAttribute => "Anonymous",
                AuthorizeAttribute { Roles: null, Policy: null } => "SignedIn",
                AuthorizeAttribute { Policy: null } authorize => $"Roles={authorize.Roles}",
                AuthorizeAttribute authorize => $"Roles={authorize.Roles};Policy={authorize.Policy}",
                _ => null,
            })
            .OfType<string>()
            .Order(StringComparer.Ordinal)
            .ToList();

        return $"{action.ControllerName}.{action.ActionName} {string.Join(',', verbs)} {action.AttributeRouteInfo?.Template}"
            + $" -> {(access.Count == 0 ? "OPEN" : string.Join(" + ", access))}";
    }
}
