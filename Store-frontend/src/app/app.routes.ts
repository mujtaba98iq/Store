import { Routes } from '@angular/router';
import { adminGuard } from '@app/core/guards/admin-guard';
import { authGuard } from '@app/core/guards/auth-guard';

export const routes: Routes = [
  {
    path: '',
    title: 'STOR — Nurture Your Glow',
    loadComponent: () => import('./modules/home/pages/home/home').then((m) => m.Home),
  },
  {
    path: 'login',
    title: 'STOR — Sign In',
    loadComponent: () => import('./modules/auth/pages/login/login').then((m) => m.Login),
  },
  {
    // The catalogue reads are anonymous; only the admin controls need a token.
    path: 'products',
    title: 'STOR — Shop the Collection',
    loadComponent: () =>
      import('./modules/products/pages/products/products').then((m) => m.Products),
  },
  {
    // One product, and the two choices that turn it into a cart line. Anonymous
    // like the listing: the product itself reads without a token, and the page
    // offers sign-in where the sizes would be, because the API guards those.
    path: 'products/:id',
    title: 'STOR — Product',
    loadComponent: () =>
      import('./modules/products/pages/product-details/product-details').then(
        (m) => m.ProductDetails,
      ),
  },
  {
    // The API addresses a cart by the caller's token, so there is nothing here to
    // show a visitor without one.
    path: 'cart',
    title: 'STOR — Your Cart',
    canActivate: [authGuard],
    loadComponent: () => import('./modules/cart/pages/cart/cart').then((m) => m.Cart),
  },
  {
    // Checks out the caller's own cart, which the API finds by the token.
    path: 'checkout',
    title: 'STOR — Checkout',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./modules/checkout/pages/checkout/checkout').then((m) => m.Checkout),
  },
  {
    // The API reads whose orders these are from the token, so like the cart there
    // is nothing to show a visitor without one.
    path: 'orders',
    title: 'STOR — My Orders',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./modules/orders/pages/my-orders/my-orders').then((m) => m.MyOrders),
  },
  {
    // The API refuses someone else's order with a 403, which the page reports as
    // not found - so a guessed id learns nothing.
    path: 'orders/:id',
    title: 'STOR — Order',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./modules/orders/pages/order-details/order-details').then((m) => m.OrderDetails),
  },
  {
    // Every control on this page is an admin one, so the whole route is guarded.
    path: 'categories',
    title: 'STOR — Categories',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./modules/categories/pages/categories/categories').then((m) => m.Categories),
  },
  {
    // Account administration, top to bottom. The API puts the whole users resource
    // behind the Admin role, so the guard on this route matches it.
    path: 'users',
    title: 'STOR — Users',
    canActivate: [adminGuard],
    loadComponent: () => import('./modules/users/pages/users/users').then((m) => m.Users),
  },
  {
    // Variants are readable by any signed-in account, but every control here
    // writes, and the API puts all of those behind the Admin role.
    path: 'product-variants',
    title: 'STOR — Product Variants',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./modules/product-variants/pages/product-variants/product-variants').then(
        (m) => m.ProductVariants,
      ),
  },
  {
    // Stock levels are readable by any signed-in account, but every control here
    // writes, and the API puts all of those behind the Admin role.
    path: 'inventories',
    title: 'STOR — Inventories',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./modules/inventories/pages/inventories/inventories').then((m) => m.Inventories),
  },
  {
    // Every customer's orders. Apart from `orders`, which is the caller's own.
    path: 'admin/orders',
    title: 'STOR — Manage Orders',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./modules/admin-orders/pages/admin-orders/admin-orders').then((m) => m.AdminOrders),
  },
  {
    path: '**',
    redirectTo: '',
  },
];
