# Auth Service Contract

Run the API with `npm run dev:auth`; it listens on port `4000`. Vite proxies `/api` to that service while the frontend runs. Set `VITE_AUTH_SERVICE_URL` only when hosting the API separately, and configure `AUTH_CORS_ORIGIN` to match the frontend origin.

## Endpoints

- `POST /api/auth/register`: accepts `{ "fullName", "email", "phoneNumber", "password", "role" }`. Public registration supports `CUSTOMER` and `MANAGER`; the role is validated server-side.
- `POST /api/auth/login`: accepts `{ "email", "password" }`; returns `{ "user": { "fullName", "email", "role" } }` and sets a session cookie.
- `GET /api/auth/me`: validates the session JWT and returns the current user in the same shape.
- `POST /api/auth/logout`: expires the auth cookie.
- `PATCH /api/auth/users/:userId/role`: ADMIN-only role assignment for `CUSTOMER`, `MANAGER`, or `ADMIN`.

All errors should return JSON such as `{ "message": "Email or password is incorrect." }` with an appropriate HTTP status. Supported roles are `CUSTOMER`, `MANAGER`, and `ADMIN`.

The service hashes passwords with BCrypt (12 rounds) and compares hashes during login. It issues and validates signed JWTs server-side, setting the session token in an `HttpOnly`, `SameSite=Strict` cookie, with `Secure` enabled in production. Never return signing secrets to the frontend or store passwords/JWTs in browser storage. Production requires `JWT_SECRET`. For the first administrator, set `AUTH_BOOTSTRAP_ADMIN_EMAIL` and `AUTH_BOOTSTRAP_ADMIN_PASSWORD` before starting the service; managers and additional admins can then be assigned through the ADMIN-only endpoint. Registration never accepts a caller-selected role.

## Room Service

- `GET /api/rooms?checkIn=YYYY-MM-DD&checkOut=YYYY-MM-DD` lists rooms and returns inventory counts for those dates. Optional filters: `type`, `location`, `minPrice`, and `maxPrice`.

Room availability respects manager availability settings. Confirmed bookings are created only by Payment Service after a successful payment or a cash-at-hotel confirmation. SQLite triggers reject overlapping date ranges.

## Manager Service

Every `/api/manager` endpoint requires a valid session whose role is exactly `MANAGER`.

- `GET /api/manager/stats` returns room counts, booking totals, pending approvals, paid revenue, and monthly revenue data.
- `GET`, `POST`, `PATCH`, and `DELETE /api/manager/rooms` manage active rooms. `PATCH /rooms/:id/availability` toggles room availability; rooms with active reservations cannot be taken offline or removed.
- `GET`, `POST`, and `DELETE /api/manager/categories` manage room categories; categories in use cannot be deleted.
- `GET /api/manager/bookings?search=...` searches booking IDs, room numbers, and customer emails. `PATCH /api/manager/bookings/:id` approves or cancels an eligible booking.
- `GET /api/manager/transactions?status=PAID|FAILED|PAY_AT_HOTEL` lists payment attempts and totals.
- Manager-only Food Service routes at `/api/food/manage` add, edit, or hide menu items and list customer food orders. Order-status transitions are restricted to `MANAGER`.

## Payment Service

- `POST /api/payments/checkouts` requires a session and accepts `{ "roomId", "checkIn", "checkOut" }`. It creates a pending checkout with room charges, food charges, 12% tax, and total; it does not reserve the room.
- `GET /api/payments/checkouts/:bookingId` returns the signed-in user’s checkout.
- `POST /api/payments/checkouts/:bookingId/attempts` accepts `paymentMethod` (`UPI`, `CARD`, `NET_BANKING`, or `CASH_AT_HOTEL`) and the demo-only `simulationResult` (`success` or `failure`). Only success confirms the room booking; a failure is recorded as an attempt and can be retried.

Payment attempts store method, outcome, amount, and transaction ID only. Card number, expiry, CVV, and UPI ID are never sent to the server or written to the database. Cash-at-hotel confirms the reservation with payment due at the property and no paid transaction ID. Direct room-booking writes are performed only by Payment Service confirmation.

## Destination Service

- `GET /api/destinations` returns the curated destination descriptions, attractions, image URLs, and available-hotel starting prices.
- `GET /api/destinations/:slug/hotels` returns currently available GrandVista hotels for that destination, including location and starting room price.

Destination and hotel records are seeded into SQLite by the service and returned to the frontend through these endpoints.

## Food Ordering Service

Create the database with `mysql -u <admin-user> -p < server/mysql/schema.sql`, then create a dedicated MySQL user with privileges limited to `grandvista_food`. Copy `.env.example` to `.env` and set `FOOD_DB_HOST`, `FOOD_DB_PORT`, `FOOD_DB_USER`, `FOOD_DB_PASSWORD`, and `FOOD_DB_NAME`. Restart the Auth Service after changing `.env`. The service creates and seeds its food menu, order, and order-item tables on first request. Set `FOOD_DB_SSL=true` when the MySQL server requires TLS.

Example least-scope grant (replace the placeholder with a unique password):

```sql
CREATE USER 'grandvista_app'@'127.0.0.1' IDENTIFIED BY '<choose-a-strong-password>';
GRANT ALL PRIVILEGES ON grandvista_food.* TO 'grandvista_app'@'127.0.0.1';
```

- `GET /api/food/menu` returns menu items grouped by their category.
- `GET /api/food/rooms` returns room numbers for delivery.
- `GET /api/food/orders` requires authentication and returns the signed-in user’s orders and statuses.
- `POST /api/food/orders` requires authentication and accepts `{ "roomNumber", "items": [{ "foodId", "quantity" }] }`. The service reads prices from MySQL and stores the order and item snapshots in one transaction.
- `PATCH /api/food/orders/:orderId/status` is restricted to managers and enforces Pending → Preparing → Delivered or Cancelled transitions.

Without MySQL credentials, the seeded menu remains available in read-only fallback mode, but placing or updating orders is disabled. New orders start as `Pending`; all four statuses are stored and shown in the order history.