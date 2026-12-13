# Mapa Maestro de Procesos, Flujos Multi-Actor y Auditoría Operativa — TapTrade

- **Documento generado bajo:** `SPEC-013`
- **Fecha de auditoría:** 13 de diciembre de 2026
- **Alcance verificado:** **30 controladores** backend (`tienda-backend/src/`), esquema **Prisma/PostgreSQL** (`tienda-backend/prisma/schema.prisma`), **76 páginas** frontend (`tienda-front/src/app/`) y recorrido interactivo de solo lectura en navegador real (`http://localhost:3000`) sobre los **5 perfiles operativos** (`Visitante`, `Comprador`, `Tienda BloodMoon`, `Tienda TapTrade` y `Superadministrador`).
- **Seguridad:** Ninguna contraseña de prueba ha sido persistida en este documento.

---

## Índice

1. [Modelo de Negocio Vigente y Arquitectura Operativa](#1-modelo-de-negocio-vigente-y-arquitectura-operativa)
2. [Catálogo de Actores, Roles y Matriz PBAC](#2-catálogo-de-actores-roles-y-matriz-pbac)
3. [Procesos Multi-Actor End-to-End (P1 a P7)](#3-procesos-multi-actor-end-to-end-p1-a-p7)
4. [Máquinas de Estado del Dominio](#4-máquinas-de-estado-del-dominio)
5. [Catálogo Completo de Módulos Backend (30 Controladores) y Páginas Frontend (76 Rutas)](#5-catálogo-completo-de-módulos-backend-30-controladores-y-páginas-frontend-76-rutas)
6. [Inventario de Módulos Legacy / Deprecados](#6-inventario-de-módulos-legacy--deprecados)
7. [Reporte de Auditoría en Navegador Real (5 Perfiles + Comparativa BloodMoon vs. TapTrade)](#7-reporte-de-auditoría-en-navegador-real-5-perfiles--comparativa-bloodmoon-vs-taptrade)
8. [Backlog Priorizado de Incoherencias y Bugs Detectados (Insumo para SPEC-014)](#8-backlog-priorizado-de-incoherencias-y-bugs-detectados-insumo-para-spec-014)

---

## 1. Modelo de Negocio Vigente y Arquitectura Operativa

**TapTrade** es un **Marketplace TCG Multi-Tienda (B2B/B2C)** y suite operativa para tiendas especializadas en juegos de cartas coleccionables (6 juegos activos en base de datos: `Magic: The Gathering`, `Pokémon TCG`, `One Piece`, `Gundam Card Game`, `Lorcana` y `Riftbound`).

- **Modelo comercial vigente:**
  - **Suscripción mensual:** `$0 CLP/mes` (sin planes pagos ni cobro por suscripción; las tiendas postulan y son filtradas manualmente por Superadmin).
  - **Comisión online:** **10% neto + 19% IVA (11,9% bruto)** sobre el subtotal de productos (no sobre el envío), recaudada automáticamente vía `marketplace_fee` en **Mercado Pago Split (`DIRECT_SPLIT`)**.
  - **Sin custodia (Escrow deprecado):** Los fondos de cada suborden van directo a la cuenta Mercado Pago vinculada de cada tienda; TapTrade no custodia dineros de terceros.
  - **Traspaso de comisiones al PVP:** En la carga de inventario (unitario o CSV masivo), la tienda dispone de 2 toggles (ON por defecto) para incluir la comisión TapTrade (`10% + IVA`) y/o la tarifa estimada de Mercado Pago (`3,19% + IVA`) en el precio final publicado al comprador mediante *gross-up*.
  - **Ventas presenciales POS:** `0%` comisión de plataforma.

---

## 2. Catálogo de Actores, Roles y Matriz PBAC

Permisos verificados en [`tienda-backend/src/auth/constants/permissions.enum.ts`](file:///c:/Users/felix/Desktop/e-commerce/tienda-backend/src/auth/constants/permissions.enum.ts):

| Actor / Rol | Alcance de Datos | Pantallas Principales | Permisos PBAC Asignados | Cuentas Auditadas en Vivo |
| :--- | :--- | :--- | :--- | :--- |
| **Visitante Anónimo** | Público (lectura) | `/`, `/landing`, `/shop`, `/stores`, `/shop/store/[subdomain]`, `/shop-details/[slug]`, `/cart`, `/sell-cards`, `/register-store`, `/contact`, `/login`, `/signup` | Sin sesión (endpoints públicos + `OptionalJwtAuthGuard`) | Sesión anónima limpia |
| **Comprador (`USER`)** | Sus propios datos | `/my-account`, `/wishlist`, `/cart`, `/checkout`, `/checkout/session/[orderId]`, `/checkout/result`, `/sell-cards` | `JwtAuthGuard` (perfil, direcciones, pedidos, notificaciones, binder, wishlist, créditos) | `felix.cabello97@gmail.com` |
| **Cajero (`CASHIER`)** | Sucursal asignada | `/admin/pos`, `/transactions`, `/orders`, `/store-credit`, `/products`, `/storage`, `/sealed`, `/buylist`, `/academy` | `POS_ACCESS`, `CASH_SHIFT_MANAGE`, `STORE_CREDIT_REDEEM`, `CATALOG_READ`, `ORDERS_DISPATCH` | Verificado en código (`AdminGuard.tsx` / `Sidebar.tsx`) |
| **Encargado Sucursal (`BRANCH_MANAGER`)** | Sucursal asignada | Todo `/admin/*` excepto `/admin/wallet` | `POS_ACCESS`, `CASH_SHIFT_MANAGE`, `STORE_CREDIT_REDEEM`, `CATALOG_READ`, `SOURCING_READ`, `LOCAL_STOCK_MANAGE`, `GLOBAL_PRICE_SYNC`, `ORDERS_DISPATCH`, `TEAM_LOCAL_MANAGE`, `LOCAL_STORE_SETTINGS` | Verificado en código |
| **Admin Holding (`COMPANY_ADMIN`)** | Multi-sucursal del Holding | Panel `/admin/*` (en sidebar omite `price-sync`, `team`, `shipping`, `games`, `devaluations`, `coupons`) | `WALLET_READ`, `WALLET_WITHDRAW`, `ORDERS_MANAGE_ALL`, `CATALOG_READ`, `SOURCING_READ`, `POS_ACCESS` | Verificado en código |
| **Dueño Holding (`COMPANY_OWNER`)** | Todas las sucursales de su Holding | Todo `/admin/*` (20 enlaces en sidebar) | Todos los permisos **excepto** `STORE_APPLICATIONS_MANAGE` *(Alerta: incluye `ACCOUNTING_READ`, ver H-01)* | `bloodmoongames@gmail.com` y `store@taptrade.cl` |
| **Superadministrador (`SUPERADMIN`)** | Global (toda la plataforma) | Todo `/superadmin/*` | 100% de los permisos (`Object.values(Permission)`) | `felix@taptrade.cl` |

---

## 3. Procesos Multi-Actor End-to-End (P1 a P7)

### P1. Onboarding, Filtrado y Activación de Tienda

- **Propósito:** Incorporar nuevas tiendas TCG al marketplace mediante postulación pública, revisión manual por Superadmin, alta técnica del holding/sucursal y vinculación OAuth de Mercado Pago.
- **Disparador:** Un dueño de tienda completa el formulario en `/register-store`.
- **Actores:** `Postulante (Visitante)` → `Superadministrador` → `Dueño de Tienda (COMPANY_OWNER)` → `Mercado Pago OAuth`.

```mermaid
sequenceDiagram
    participant V as "Postulante (Visitante)"
    participant FE as "Frontend Next.js"
    participant API as "Backend NestJS"
    participant SA as "Superadministrador"
    participant ST as "Dueño Tienda (ADMIN)"
    participant MP as "Mercado Pago OAuth"

    V->>FE: Completa /register-store (valida subdominio)
    FE->>API: GET /store-registration/check-subdomain/:sub
    FE->>API: POST /store-applications
    API-->>V: Solicitud creada (status = NEW)
    SA->>API: GET /store-applications (revisa bandeja)
    SA->>API: PATCH /store-applications/:id (NEW -> IN_PROGRESS)
    SA->>API: POST /stores (crea User + Company + Store)
    SA->>API: PATCH /store-applications/:id (IN_PROGRESS -> CLOSED)
    ST->>API: POST /auth/admin/login
    ST->>API: GET /payments/mp/connect
    API-->>MP: Redirección OAuth con state HMAC
    MP->>API: GET /payments/mp/callback (code + state)
    API-->>ST: Credenciales cifradas guardadas -> /admin/profile
```

| Fase | Actor Responsable | Pantalla UI / Endpoint API | Regla / Validación | Resultado / Estado en BD |
| :---: | :--- | :--- | :--- | :--- |
| **1** | Postulante | `/register-store` → `GET /store-registration/check-subdomain/:sub` y `POST /store-applications` | Rate limit 5/min (`@Throttle`). Valida disponibilidad de subdominio y datos de contacto. | Se crea registro `StoreApplication` en estado `NEW`. |
| **2** | Superadministrador | `/superadmin/applications` → `GET /store-applications` y `PATCH /store-applications/:id` | Requiere `Permission.STORE_APPLICATIONS_MANAGE`. Registra `reviewedByUserId`, `reviewedAt`, `adminNotes`. | `StoreApplication.status` pasa de `NEW` a `IN_PROGRESS`. |
| **3** | Superadministrador | `/superadmin/stores` → `POST /stores` | Crea en transacción `User (ADMIN)`, `Company`, `CompanyMember (OWNER)`, `Store` y `StoreMember (BRANCH_MANAGER)`. *(No existe vínculo automático desde `StoreApplication` a `Store`)*. | Holding y sucursal creados y activos. |
| **4** | Superadministrador | `/superadmin/applications` → `PATCH /store-applications/:id` | Marca la gestión comercial como concluida. | `StoreApplication.status = CLOSED`. |
| **5** | Dueño de Tienda | `/admin/profile` → `GET /payments/mp/connect` → `GET /payments/mp/callback` | Requiere `LOCAL_STORE_SETTINGS`. Callback valida `state` HMAC firmado y guarda `accessToken`/`refreshToken` cifrados (`MpTokenService.saveStoreCredentials`). | Tienda habilitada para recibir pagos directos vía Split MP. |

- **Resultado final del proceso:** Tienda visible en `/stores` y `/shop/store/[subdomain]`, con credenciales de administración y cuenta Mercado Pago vinculada lista para operar ventas online.

---

### P2. Catálogo Global, Inventario Local y Sincronización de Precios

- **Propósito:** Mantener sincronizado el catálogo maestro de cartas y precios de mercado USD (APIs externas) para que las tiendas carguen su stock local con conversión a CLP, devaluaciones por condición/idioma y traspaso de comisiones.
- **Disparador:** Sincronización manual/programada en Superadmin o alta unitaria/masiva de inventario en una tienda.
- **Actores:** `APIs TCG (Scryfall, PokemonTCG, Riftcodex, etc.)` → `Superadministrador` → `Admin Tienda` → `Comprador / Visitante`.

```mermaid
flowchart LR
    EXT["APIs Externas TCG"] -->|"Importar ediciones / precios"| SA["Superadmin (/superadmin/sync/*)"]
    SA -->|"Product / PriceHistory (USD)"| DB[("PostgreSQL")]
    CRON["Crons Horario y Medianoche"] -->|"Actualiza precios e índice local"| DB
    ST["Admin Tienda (/admin/products, /currencies, /devaluations, /storage)"] -->|"Stock + Tasa USD + Devaluaciones + Toggles 10%+IVA / MP"| DB
    DB -->|"PVP CLP con IVA"| BUY["Comprador (/shop, /shop-details)"]
```

| Fase | Actor Responsable | Pantalla UI / Endpoint API | Regla / Validación | Resultado / Estado en BD |
| :---: | :--- | :--- | :--- | :--- |
| **1** | Superadministrador | `/superadmin/sync/editions`, `/sync/prices`, `/config/sync` → `POST /sync/set`, `POST /price-updater/sync-*` | `RolesGuard(SUPERADMIN)` y `GLOBAL_PRICE_SYNC` para schedules. Respaldos CSV en `/sync/backups`. | Catálogo global (`Product`, `Expansion`, `PriceHistory`) actualizado en USD. |
| **2** | Sistema (Cron) | `price-scheduler.service.ts` (cada hora) y `local-price-index.service.ts` (00:00) | Actualiza precios programados y calcula índice de mercado local. | Precios de referencia actualizados automáticamente. |
| **3** | Admin Tienda | `/admin/currencies`, `/admin/devaluations`, `/admin/storage` → `POST /stores/me/exchange-rates`, `PATCH /stores/me/devaluations`, `POST /storage-locations` | Configura dólar por juego, degradación por condición/idioma y carpetas/cajas físicas. | Reglas comerciales y ubicaciones físicas (`StorageLocation`) persistidas. |
| **4** | Admin Tienda | `/admin/products` (Modal unitario o CSV masivo) → `POST /products`, `POST /products/bulk-upload`, `PATCH /products/inventory/bulk-prices` | Permite ingresar cualquier variante primero; calcula referencia NM/EN inversa, aplica toggles de comisión (`10% + IVA` y `MP 3,19% + IVA`) sin doble *gross-up* y ofrece recalcular variantes hermanas (`SiblingRecalculateModal`). | `InventoryItem` creado/actualizado con precio PVP en CLP y ubicación física. |
| **5** | Visitante / Comprador | `/shop`, `/shop-details/[slug]`, `/shop/store/[subdomain]` → `GET /products`, `GET /products/by-slug/:slug` | Consulta pública cacheada y filtrada por juego, edición, tienda y disponibilidad. | Cartas visibles y comprables con precio final todo incluido. |

- **Resultado final del proceso:** Inventario físico sincronizado con precios en CLP consistentes con las reglas tributarias y comerciales de cada tienda.

---

### P3. Descubrimiento, Importador Multi-TCG y Compra Split Multi-Tienda

- **Propósito:** Permitir al comprador armar un carrito (manualmente o importando un mazo completo de cualquiera de los 6 TCGs) y pagar en un flujo split multi-tienda con reserva temporal de stock y liquidación directa en Mercado Pago.
- **Disparador:** Comprador agrega cartas al carrito o usa el Importador Multi-TCG y avanza a `/checkout`.
- **Actores:** `Comprador` → `Backend TapTrade` → `Mercado Pago` → `Webhook MP` → `Tienda`.

```mermaid
sequenceDiagram
    participant B as "Comprador"
    participant FE as "Carrito / Checkout"
    participant API as "Backend NestJS"
    participant MP as "Mercado Pago"
    participant CRON as "Cron Reservas (1 min)"

    B->>FE: Importa mazo Multi-TCG (opcional)
    FE->>API: POST /products/deck-import/match
    API-->>FE: Copias más baratas al carrito + faltantes a /wishlist/bulk
    B->>FE: Configura envío por tienda y confirma en /checkout
    FE->>API: POST /payments/mp/split-checkout
    API-->>FE: Order + N VendorOrders + StockReservation (15 min) + init_point MP por tienda
    alt Paga dentro de 15 min
        B->>MP: Completa pago en Checkout Pro (marketplace_fee = 10% + IVA)
        MP->>API: POST /payments/mp/webhook (x-signature HMAC)
        API->>MP: Verifica estado real del pago con token de tienda
        API-->>API: Transacción: VendorOrder=PAID/DIRECT_SPLIT, descuenta stock, limpia wishlist
        B->>FE: Regresa a /checkout/result -> POST /payments/mp/verify-return
    else Expira TTL 15 min o cancela
        CRON->>API: Libera StockReservation y marca VendorOrder=CANCELLED
    end
```

| Fase | Actor Responsable | Pantalla UI / Endpoint API | Regla / Validación | Resultado / Estado en BD |
| :---: | :--- | :--- | :--- | :--- |
| **1** | Comprador | `/cart` o Drawer → `POST /products/deck-import/match` y `POST /wishlist/bulk` | Patrón Strategy por juego (`magic`, `pokemon`, `onepiece`, `gundam`, `lorcana`, `riftbound`). Ejecución en segundo plano (`DeckImportContext`) con píldora flotante. | Copias más económicas agregadas al carrito; faltantes a `Wishlist`. |
| **2** | Comprador | `/checkout` → `POST /shipping/quote-cart`, `POST /coupons/validate`, `POST /payments/mp/split-checkout` | Agrupa ítems por tienda, valida stock y token MP OAuth de cada tienda, calcula `marketplace_fee` (`10% + IVA` solo sobre subtotal de productos, no envío). | Crea `Order (PENDING)`, `N VendorOrder (PENDING)`, `StockReservation (15 min)` y preferencias MP; devuelve `sessionToken` HMAC. |
| **3** | Comprador | `/checkout/session/[orderId]` → Mercado Pago Checkout Pro | El comprador paga cada suborden de tienda por separado (Split secuencial). Puede cancelar subórdenes pendientes vía `POST /payments/mp/cancel-pending/:orderId`. | Pago procesado en la cuenta Mercado Pago de cada tienda. |
| **4** | Mercado Pago / Sistema | `POST /payments/mp/webhook` (y respaldo `POST /payments/mp/verify-return`) | Valida firma HMAC `x-signature` (si existe `MERCADOPAGO_WEBHOOK_SECRET`), consulta API MP con token de la tienda, opera idempotentemente en transacción. | `VendorOrder`: `PAID` + `DIRECT_SPLIT` + `PENDING_DISPATCH`/`PENDING_PICKUP`. Descuenta `stock`, libera `reservedStock`, recalcula `Order` (`PAID` o `PARTIALLY_PAID`), limpia `Wishlist`, envía correo. |
| **5** | Sistema (Cron) | `reservation.cron.ts` (cada 1 minuto) | Si pasan 15 minutos sin pago aprobado, revierte reservas expiradas. | `StockReservation = CANCELLED`, `reservedStock` liberado, `VendorOrder = CANCELLED`. |

- **Resultado final del proceso:** Orden pagada con fondos liquidados directamente a la cuenta MP de cada tienda y comisión transferida a TapTrade, stock descontado y orden lista para preparación.

---

### P4. Cumplimiento, Picking por Carpeta, Despacho y Notificaciones al Comprador

- **Propósito:** Guiar a la tienda en la búsqueda física de cartas en sus carpetas/cajas, registrar evidencia fotográfica del despacho y notificar al comprador en la app y por correo.
- **Disparador:** `VendorOrder` pasa a estado `PAID` con `deliveryStatus = PENDING_DISPATCH` o `PENDING_PICKUP`.
- **Actores:** `Admin Tienda / Cajero` → `Backend TapTrade` → `Comprador`.

| Fase | Actor Responsable | Pantalla UI / Endpoint API | Regla / Validación | Resultado / Estado en BD |
| :---: | :--- | :--- | :--- | :--- |
| **1** | Admin Tienda / Cajero | `/admin/orders` → `GET /payments/orders` | Revisa subórdenes pagadas pendientes; el modal de detalle agrupa las cartas por su `StorageLocation` (carpeta/caja) para picking rápido. | Cartas recolectadas físicamente. |
| **2** | Admin Tienda / Cajero | `/admin/orders` → `POST /upload/image` + `PATCH /payments/vendor-orders/:id/dispatch` | Exige que la orden esté `PAID`, courier válido y número de seguimiento; adjunta hasta 3 fotos (`DispatchEvidence` con TTL de 35 días). *(Nota: ver incoherencia H-02 sobre autorización PBAC).* | `VendorOrder.deliveryStatus = DISPATCHED`, tracking y evidencias guardadas. |
| **3** | Admin Tienda | `/admin/orders` → `PATCH /withdrawals/vendor-orders/:id/buyer-dte` | Requiere `ORDERS_DISPATCH`. Adjunta referencia/folio de boleta o factura emitida al comprador. | `buyerDte` registrado en `VendorOrder`. |
| **4** | Comprador | Header (`OrderNotificationsBell`) y `/my-account` → `GET /users/me/order-notifications`, `GET /users/me/orders`, `GET /shipping/validate-tracking` | Notificaciones in-app derivadas en tiempo real desde `VendorOrder`; el comprador consulta tracking y estado del paquete. | Comprador informado del estado y seguimiento del envío. |

- **Resultado final del proceso:** Pedido despachado con respaldo fotográfico, boleta asociada y trazabilidad visible para el comprador.

---

### P5. Venta de Cartas por Jugadores (Binder / Buylist) y Store Credit

- **Propósito:** Permitir que jugadores ofrezcan cartas a tiendas (vía Buylist pública o Carpeta de Venta / Binder) y que las tiendas las compren en efectivo o en Crédito de Tienda (`StoreCredit`) canjeable en POS.
- **Disparador:** Jugador publica cartas en su Binder o consulta `/sell-cards`; o bien acude presencialmente a la tienda con cartas del Buylist.
- **Actores:** `Comprador (Vendedor de Cartas)` ↔ `Admin Tienda / Cajero`.

| Fase | Actor Responsable | Pantalla UI / Endpoint API | Regla / Validación | Resultado / Estado en BD |
| :---: | :--- | :--- | :--- | :--- |
| **1** | Admin Tienda | `/admin/buylist` → `POST /buylist/me`, `POST /buylist/me/batch`, `PATCH/DELETE /buylist/me/:id` | Define lista de cartas que compra la tienda y porcentajes de pago (efectivo vs. store credit desde `/admin/currencies`). | `BuyListItem` publicado en `/sell-cards` y vitrina de tienda. |
| **2** | Comprador | `/my-account?tab=sell-binder` → `POST /binder`, `PATCH/DELETE /binder/:id` y `/sell-cards` → `GET /buylist/public/all` | Hasta 50 cartas en Binder personal visibles para el radar de tiendas. | `BinderItem` activo en el radar comunitario. |
| **3** | Admin Tienda | `/admin/sourcing` → `GET /binder/community` | Requiere `SOURCING_READ` y `CATALOG_READ`. Permite contactar jugadores con cartas buscadas. | Contacto comercial iniciado. |
| **4** | Admin Tienda / Cajero | `/admin/pos` (operación compra/trade-in) → `POST /pos/buy` | Requiere turno de caja `OPEN` (`CashShift`) y `POS_ACCESS`. Permite pagar en `CASH` o `STORE_CREDIT`. | Se registra `CashPurchase`; si es crédito, abona `StoreCredit` + `StoreCreditTransaction (BUYLIST_TRADE)`. |
| **5** | Comprador / Cajero | `/my-account?tab=credits` → `GET /users/me/store-credits`; canje en `/admin/pos` (`POST /pos/sales`) o ajuste en `/admin/store-credit` (`POST /store-credit/adjust`) | El comprador visualiza su saldo por tienda y lo canjea presencialmente en POS (`STORE_CREDIT` o `MIXED`). *(No habilitado aún en checkout online).* | Saldo descontado y transacción registrada en historial. |

- **Resultado final del proceso:** Tienda adquiere inventario de jugadores y fideliza compras mediante crédito interno trazable.

---

### P6. Venta Presencial (POS), Turnos de Caja y Sincronización Offline

- **Propósito:** Operar ventas en mostrador físico con control de apertura/cierre de caja (arqueo), medios de pago presenciales y soporte de ventas offline.
- **Disparador:** Cajero o encargado abre turno en `/admin/pos`.
- **Actores:** `Cajero / Encargado / Dueño de Tienda` (y cliente presencial).

| Fase | Actor Responsable | Pantalla UI / Endpoint API | Regla / Validación | Resultado / Estado en BD |
| :---: | :--- | :--- | :--- | :--- |
| **1** | Cajero / Admin | `/admin/pos` → `POST /pos/shift/open` | Solo puede haber 1 `CashShift` en estado `OPEN` por sucursal. | Turno abierto con monto inicial de caja. |
| **2** | Cajero / Admin | `/admin/pos` → `GET /pos/search`, `GET /pos/catalog-cache`, `POST /pos/sales` | Exige turno `OPEN`. Soporta `CASH`, `CARD_POS`, `TRANSFER`, `STORE_CREDIT`, `MIXED`. Aplica `0%` comisión TapTrade. | Crea `Order (origin=POS_IN_STORE, status=PAID)`, `VendorOrder (deliveryStatus=DELIVERED, settlementStatus=SETTLED)`, descuenta stock. *(Ver bug H-03: órdenes POS antiguas/mixtas aparecen en `/admin/orders` como Por Despachar).* |
| **3** | Cajero / Admin | `/admin/pos` → `POST /pos/sales/sync-offline` | Sincroniza ventas capturadas en modo sin conexión al recuperar red. | Ventas offline persistidas y stock conciliado. |
| **4** | Cajero / Admin | `/admin/pos` y `/admin/transactions` → `POST /pos/shift/close`, `GET /pos/transactions-ledger` | Calcula arqueo esperado vs. declarado y cierra el turno. | `CashShift.status = CLOSED`, libro de caja actualizado. |

- **Resultado final del proceso:** Ventas de mostrador descontadas del mismo stock del marketplace, con cuadratura de caja y trazabilidad en libro diario.

---

### P7. Demanda Insatisfecha (Wishlist), Contabilidad F29 y Postventa / Reembolsos

- **Propósito:** Convertir demanda no satisfecha en oportunidades de reposición para tiendas y mantener cuadratura tributaria (F29) ante ventas, comisiones, reembolsos y contracargos.
- **Disparador:** Comprador guarda cartas en Wishlist (o vía Importador Multi-TCG), cierre mensual tributario o notificación de reembolso/contracargo desde Mercado Pago.
- **Actores:** `Comprador` → `Admin Tienda` → `Superadministrador` ↔ `Mercado Pago Webhook`.

| Fase | Actor Responsable | Pantalla UI / Endpoint API | Regla / Validación | Resultado / Estado en BD |
| :---: | :--- | :--- | :--- | :--- |
| **1** | Comprador | `/wishlist` o Importador Multi-TCG → `POST /wishlist/:productId`, `POST /wishlist/bulk` | Guarda cartas deseadas; se eliminan automáticamente al comprarlas (en webhook MP). | Demanda registrada en `Wishlist`. |
| **2** | Admin Tienda | `/admin/wishlist` → `GET /wishlist/count`, `GET /wishlist/products/:productId/leads` | Muestra qué cartas buscan los jugadores para priorizar reposición/buylist. | Leads de demanda visibles por tienda. |
| **3** | Admin Tienda | `/admin/wallet` → `GET /withdrawals/tax-summary`, `GET /withdrawals/tax-sales-csv` | Requiere `WALLET_READ`. Calcula débito fiscal IVA, PPM Pro-Pyme (0,25%), comisiones y exporta CSV tributario para F29. *(Ver bug H-04: BloodMoon muestra 0% comisión aquí).* | Resumen mensual F29 y respaldo CSV descargable. |
| **4** | Superadministrador | `/superadmin/accounting` → `GET /accounting/summary`, `GET /accounting/export` | Requiere `ACCOUNTING_READ`. Consolida ingresos de plataforma, IVA y comisiones. *(Ver bug H-05: aún suma 37 UF de suscripciones SaaS, 3% comisión y Escrow).* | Reporte tributario global de TapTrade. |
| **5** | Mercado Pago / Superadmin | Automático: `POST /payments/mp/webhook` (`refunded`/`charged_back`). Manual: `POST /accounting/ledger/refund` y `POST /accounting/ledger/adjustment` | Webhook transiciona `PAID → REFUNDED` de forma atómica e idempotente **sin restaurar stock automáticamente** (regla `SPEC-008` Opción A). | `VendorOrder` marcada `REFUNDED`/`DISPUTED` y asiento en ledger contable. |

- **Resultado final del proceso:** Inteligencia de demanda para tiendas, reportes F29 exportables y trazabilidad financiera ante devoluciones o contracargos.

---

## 4. Máquinas de Estado del Dominio

| Entidad | Campo | Estados Verificados (`schema.prisma`) | Transiciones Activas y Disparador |
| :--- | :--- | :--- | :--- |
| `Order` / `VendorOrder` | `status` (`OrderStatus`) | `PENDING`, `PARTIALLY_PAID`, `PAID`, `FAILED`, `CANCELLED`, `REFUNDED` | `PENDING → PAID` (Webhook MP / `verify-return`); `PENDING → CANCELLED` (Comprador / Cron 15 min / Rollback); `PAID → REFUNDED` (Webhook MP o `POST /accounting/ledger/refund`). `Order.status` se recalcula desde sus `VendorOrder`. |
| `VendorOrder` | `deliveryStatus` | `PENDING_DISPATCH`, `PENDING_PICKUP`, `DISPATCHED`, `DELIVERED` | Online: `PENDING_DISPATCH`/`PENDING_PICKUP → DISPATCHED` (Tienda en `/admin/orders`). POS: nace `DELIVERED`. *(No existe confirmación de entrega final online `DISPATCHED → DELIVERED`)*. |
| `VendorOrder` | `settlementStatus` | `DIRECT_SPLIT`, `SETTLED`, `REFUNDED`, `DISPUTED` *(Legacy: `HELD_ESCROW`, `AVAILABLE`, `LOCKED_IN_SETTLEMENT`)* | Online vigente: `DIRECT_SPLIT` (terminal salvo `REFUNDED`/`DISPUTED`). POS: `SETTLED`. |
| `StockReservation` | `status` | `PENDING`, `CANCELLED` (o eliminada al pagar) | `PENDING` al iniciar checkout → eliminada al aprobar pago o `CANCELLED` tras 15 min por `reservation.cron.ts`. |
| `StoreApplication` | `status` | `NEW`, `IN_PROGRESS`, `CLOSED` | `NEW` (postulación pública) → `IN_PROGRESS` → `CLOSED` (Superadmin en `/superadmin/applications`). |
| `CashShift` | `status` | `OPEN`, `CLOSED` | `OPEN` (`openShift`, máximo 1 abierto por tienda) → `CLOSED` (`closeShift`). |
| `Company` | `verificationStatus` | `PENDING_VERIFICATION`, `PENDING_DOCS`, `ENABLED`, `SUSPENDED`, `BLOCKED` | Gestionado por Superadmin vía `PATCH /stores/companies/:id/compliance`. |
| `WithdrawalRequest` *(Legacy)* | `status` | `PENDING`, `APPROVED`, `COMPLETED`, `REJECTED`, `FAILED` | Remanente del modelo Escrow; existe 1 registro histórico `PENDING` de BloodMoon (`$15.500`). |

---

## 5. Catálogo Completo de Módulos Backend (30 Controladores) y Páginas Frontend (76 Rutas)

### 5.1 Backend — 30 Controladores (`tienda-backend/src/`)

| Controlador | Prefijo API (`/api/v1/...`) | Autorización Real | Estado | Observación Clave |
| :--- | :--- | :--- | :---: | :--- |
| `app.controller.ts` | `/`, `/health` | Público (`@SkipThrottle` en health) | **ACTIVO** | Healthcheck Neon (`SELECT 1`) usado por Render y keep-alive. |
| `auth.controller.ts` | `/auth` | Público + `@Throttle` | **ACTIVO** | Contiene `if` manual de rol en `:33` (viola `AGENTS.md §5`). |
| `users.controller.ts` | `/users` | `JwtAuthGuard` (+ `RolesGuard` en search) | **ACTIVO** | Perfil, direcciones, pedidos, notificaciones in-app, créditos. |
| `stores.controller.ts` | `/stores` | Público + `JWT` + `RolesGuard` + `PermissionsGuard` | **ACTIVO** | Mezcla `RolesGuard` y PBAC; password default `'TapTrade2026!'` en service. |
| `store-applications.controller.ts` | `/store-applications` | Público (`POST`) + `PBAC(STORE_APPLICATIONS_MANAGE)` | **ACTIVO** | Cumple PBAC estricto. |
| `products.controller.ts` | `/products` | Público + `RolesGuard` + `PBAC` (en bulk-prices) | **ACTIVO** | Catálogo, inventario, CSV masivo, `deck-import/match`. Mezcla `RolesGuard` y manual checks. |
| `storage-locations.controller.ts` | `/storage-locations` | `PBAC(CATALOG_READ, LOCAL_STOCK_MANAGE)` | **ACTIVO** | Cumple PBAC estricto. |
| `games.controller.ts` | `/games` | Público (`GET`) + `RolesGuard` | **ACTIVO** | Sin PBAC. |
| `expansions.controller.ts` | `/expansions` | `RolesGuard` | **ACTIVO** | Sin PBAC. |
| `currencies.controller.ts` | `/currencies` | Público (`GET`) + `RolesGuard` | **ACTIVO** | Sin PBAC. |
| `locations.controller.ts` | `/locations` | Público (`GET`) + `RolesGuard` | **ACTIVO** | Regiones, comunas y zonas de envío. |
| `shipping.controller.ts` | `/shipping` | Público + `RolesGuard` | **ACTIVO** | Cotización carrito, Starken, Chilexpress, tracking. |
| `coupons.controller.ts` | `/coupons` | Público (`validate`) + `RolesGuard` | **ACTIVO** | Sin PBAC. |
| `wishlist.controller.ts` | `/wishlist` | `JwtAuthGuard` + `RolesGuard` (leads/count) | **ACTIVO** | Incluye `POST /wishlist/bulk`. |
| `binder.controller.ts` | `/binder` | `JwtAuthGuard` + `PBAC(SOURCING_READ, CATALOG_READ)` | **ACTIVO** | Carpeta de venta de jugadores y radar comunitario. |
| `buylist.controller.ts` | `/buylist` | Público (`public/*`) + `RolesGuard` | **ACTIVO** | Sin PBAC. |
| `pos.controller.ts` | `/pos` | `RolesGuard` + `PBAC(POS_ACCESS)` | **ACTIVO** | Mezcla `RolesGuard` + `if` manual `sessionType`; turnos no exigen `CASH_SHIFT_MANAGE`. |
| `store-credit.controller.ts` | `/store-credit` | `RolesGuard` (+ `@UseGuards(JwtAuthGuard)` redundante) | **ACTIVO** | No usa `STORE_CREDIT_REDEEM`. |
| `payments.controller.ts` | `/payments` | `OptionalJWT` + `JWT` + `RolesGuard` + Webhook HMAC | **ACTIVO** | `dispatch` usa solo `JWT` (sin `ORDERS_DISPATCH`); endpoints Webpay/legacy comentados. |
| `mp-oauth.controller.ts` | `/payments/mp` | `PBAC(LOCAL_STORE_SETTINGS)` + Callback HMAC | **ACTIVO** | Fallback `'fallback_secret'` si falta `JWT_SECRET`. |
| `sync.controller.ts` | `/sync` | `RolesGuard` + `PBAC(GLOBAL_PRICE_SYNC)` | **ACTIVO** | Sincronización de ediciones, precios dealer, schedules y backups. |
| `price-updater.controller.ts` | `/price-updater` | `RolesGuard(SUPERADMIN)` | **ACTIVO** | Solapado funcionalmente con `/sync`. |
| `accounting.controller.ts` | `/accounting` | `PBAC(ACCOUNTING_READ)` | **ACTIVO** | Mutaciones (`refund`/`adjustment`) bajo permiso de lectura `ACCOUNTING_READ` (alcanzable por `COMPANY_OWNER`). |
| `settings.controller.ts` | `/settings` | Público (`GET`) + `RolesGuard(SUPERADMIN)` | **ACTIVO** | Configuración global. |
| `upload.controller.ts` | `/upload` | `RolesGuard` | **ACTIVO** | Carga/borrado de imágenes en Cloudinary. |
| `withdrawals.controller.ts` | `/withdrawals` | `PBAC(WALLET_*, ORDERS_DISPATCH, ACCOUNTING_READ)` | **MIXTO / LEGACY** | `tax-summary`, `tax-sales-csv` y `buyer-dte` son **ACTIVOS**; `request`/`approve`/`complete`/`reject` son **LEGACY Escrow**. |
| `plans.controller.ts` | `/plans`, `/features/plans` | Público (`GET`) + `RolesGuard(SUPERADMIN)` | **LEGACY** | Planes SaaS en UF; aún consultado por `/superadmin/stores` y `useStoreProfile`. |
| `store-registration.controller.ts` | `/store-registration` | Público | **LEGACY PARCIAL** | Solo `check-subdomain` se usa hoy; `plans`/`quote` (UF) siguen expuestos; `init`/`confirm`/`register-free` comentados. |
| `subscriptions.controller.ts` | `/subscriptions` | `PBAC(HOLDING_SETTINGS)` (**`POST renew/confirm` sin guard**) | **LEGACY** | Sin uso desde el front; `renew` aún usa `WebpayProvider`. |
| `tax.controller.ts` | `/checkout` (`POST /quote`) | Público | **LEGACY / MUERTO** | Sin consumidores en el front; comentario habla de `3% + IVA` y `gateway = WEBPAY`. |

### 5.2 Frontend — Resumen de 76 Páginas (`tienda-front/src/app/`)

- **18 páginas Storefront / Comprador (`(site)/`):** Todas **ACTIVAS** (`/`, `/shop`, `/shop/store/[subdomain]`, `/shop-details/[slug]`, `/stores`, `/cart`, `/checkout`, `/checkout/session/[orderId]`, `/checkout/result`, `/my-account`, `/wishlist`, `/sell-cards`, `/contact`, `/verify-email`, `/terms-and-conditions`, `/privacy-policy`, `/mail-success`, `/error`).
- **7 páginas Auth / Onboarding / Landing:** 6 **ACTIVAS** (`/landing`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/register-store`) + 1 **LEGACY** (`/register-store/confirm` → redirige a `/register-store`).
- **26 páginas Panel Tienda (`/admin/*`):** 23 **ACTIVAS** + 1 **ALIAS** (`/admin/statistics` → redirect `/admin/sales`) + 2 **LEGACY** (`/admin/subscription` informativa oculta del sidebar, `/admin/subscription/confirm` → redirect `/admin/wallet`).
- **25 páginas Panel Superadmin (`/superadmin/*`):** 16 **ACTIVAS** (incluyendo `/superadmin/config/supported-currencies` que no tiene enlace en el menú) + 7 **REDIRECTS** (`/superadmin/sync` y `/superadmin/sync/{magic,pokemon,gundam,lorcana,onepiece,riftbound}` → `/superadmin/sync/editions`) + 2 **LEGACY EXPUESTAS** (`/superadmin/config/plans` y `/superadmin/payouts`, ocultas del sidebar pero totalmente operables por URL directa).

---

## 6. Inventario de Módulos Legacy / Deprecados

| Elemento | Ubicación | Estado Actual | Riesgo / Acción Sugerida |
| :--- | :--- | :--- | :--- |
| `subscriptions.controller.ts` + `WebpayProvider` | `tienda-backend/src/subscriptions/`, `payments.module.ts` | Registrado en `AppModule`; `POST /subscriptions/renew/confirm` es público sin guard. | **Alto:** Desregistrar módulo o bloquear endpoints; eliminar `WebpayProvider`. |
| `/superadmin/payouts` + `withdrawals` (flujo retiro) | `tienda-front/src/app/superadmin/payouts/page.tsx`, `withdrawals.service.ts` | Accesible por URL directa; muestra copy de Webpay y 1 retiro `PENDING` de BloodMoon con botones activos. | **Alto:** Deshabilitar/archivar UI de retiros y separar endpoints F29 (`tax-summary`, `tax-sales-csv`, `buyer-dte`) de la lógica Escrow. |
| `/superadmin/config/plans` + `plans.controller.ts` | `tienda-front/src/app/superadmin/config/plans/page.tsx`, `plans.controller.ts` | Accesible por URL directa con CRUD de 6 planes en UF; aún consultado por `/superadmin/stores` y `useStoreProfile`. | **Medio:** Desacoplar dependencias de `GET /plans` y deshabilitar la pantalla. |
| `POST /payments/process` en Checkout | `tienda-front/src/app/(site)/(pages)/checkout/_components/index.tsx:343` | Llamada viva en código hacia endpoint comentado (`404`) en `payments.controller.ts:181-213`. | **Alto:** Verificar si es código muerto o alcanzable desde algún flujo de Brick y limpiar. |
| `tax.controller.ts` (`POST /checkout/quote`) | `tienda-backend/src/tax/tax.controller.ts` | Sin uso en front; refiere a 3% y Webpay. | **Bajo:** Eliminar o deprecar. |
| `/admin/subscription*`, `/register-store/confirm`, `/superadmin/sync/{juego}` | `tienda-front/src/app/` | Redirecciones o pantalla informativa estática. | **Bajo:** Mantener redirects temporales o limpiar en `SPEC-014`. |

---

## 7. Reporte de Auditoría en Navegador Real (5 Perfiles + Comparativa BloodMoon vs. TapTrade)

Todas las pruebas se ejecutaron en contextos aislados sobre `http://localhost:3000` en modo **solo lectura segura** (0 compras reales, 0 mutaciones de BD), con cierre limpio de sesión entre cada rol.

### 7.1 Resumen de Salud por Perfil

| Perfil Auditado | Rutas Probadas | HTTP 4xx/5xx | Errores Consola JS/React | Soporte Modo Claro / Oscuro | Veredicto |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **1. Visitante Anónimo** | 13 rutas + modal Importar Mazo + 3 redirects protegidos | 0 fallos API (solo 403 externo de Google GSI en `/login`) | 0 en storefront; `[GSI_LOGGER]` en `/login`; warn Recharts en `/shop-details` | **OK** (buen contraste en ambos modos) | **Con observaciones** (copy legacy en `/sell-cards` y `/privacy-policy`, footer a `/admin/buylist`, `soporte@tapmaster.cl`) |
| **2. Comprador (`felix.cabello97@gmail.com`)** | `/my-account` (5 pestañas), Header Bell, `/wishlist`, `/sell-cards`, `/checkout` | 0 fallos API | **1 Error React (`Hydration failed`)** en `<MyAccount>` (avatar `T` vs `F`) | **OK** en `/my-account` | **Con observaciones** (hydration error, Binder `$0,44 CLP`, wishlist `$0`/`$3 CLP`, pedidos POS con texto courier) |
| **3. Tienda BloodMoon (`bloodmoongames@gmail.com`)** | 22 rutas `/admin/*` + modales inventario y CSV | 0 fallos API | 0 errores JS (2 warns Recharts en `/admin/sales`) | **Sin soporte Modo Claro** (panel fijo oscuro) | **Con errores críticos** (`0% + IVA` en `/admin/wallet` vs `10%` en `/admin/products`, 6 ventas POS en `Por Despachar` Starken, copy custodia/Webpay) |
| **4. Tienda TapTrade (`store@taptrade.cl`)** | 9 rutas clave `/admin/*` | 0 fallos API | 0 errores JS (2 warns Recharts en `/admin/sales`) | **Sin soporte Modo Claro** (panel fijo oscuro) | **Con observaciones** (MP no vinculada con texto contradictorio "Opcional / cuenta central", `10% + IVA` consistente) |
| **5. Superadministrador (`felix@taptrade.cl`)** | 18 rutas `/superadmin/*` (incluyendo 3 ocultas) | 0 fallos API | 0 errores JS | **Sin soporte Modo Claro** (panel fijo oscuro) | **Con errores críticos** (`/superadmin/accounting` suma 37 UF SaaS + 3% + Escrow/Transbank; rutas legacy accesibles; "Volver a la Tienda" roto; marca "TapMaster") |

### 7.2 Comparativa Real: Tienda BloodMoon vs. Tienda TapTrade

| Dimensión | Tienda BloodMoon (`bloodmoongames@gmail.com`) | Tienda TapTrade (`store@taptrade.cl`) |
| :--- | :--- | :--- |
| **Rol / Holding** | `Propietario de Empresa` / `DUEÑO HOLDING` (`OWN`) | `Propietario de Empresa` / `DUEÑO HOLDING` (`OWN`) |
| **Sucursales** | 1 (`BloodMoonGames1`, subdominio `bloodmoongames`, Providencia RM) | 1 (`TapTrade Store`, subdominio `taptrade`, Santiago Centro RM) |
| **Menú lateral** | 20 enlaces (idéntico) | 20 enlaces (idéntico) |
| **Estado Mercado Pago OAuth** | **Vinculada y activa** (`ACTUALIZAR VINCULACIÓN`) | **No vinculada** (`VINCULAR CON MERCADO PAGO`) |
| **Comisión mostrada en `/admin/wallet`** | **`0% + IVA`** *(Incoherente con `/admin/products` y `/superadmin/stores` que muestran `10% + IVA`)* | **`10% + IVA`** *(Consistente)* |
| **Inventario / Carpetas** | ~36 variantes, 83 copias sin asignar; 0 carpetas | 2 singles (2 variantes, 1 copia sin asignar); 0 carpetas |
| **Pedidos en `/admin/orders`** | 10 totales (**7 Por Despachar, 6 son ventas `POS-*` mal clasificadas con Starken**) | 2 totales (1 Por Despachar, 1 Despachado) |
| **Estado de Caja (`/admin/pos`)** | Turno **ABIERTO** (`Cajero Principal`) | Turno **CERRADO** |
| **Retiros legacy (`/admin/wallet`)** | 1 retiro `PENDING` de `$15.500` (también visible en `/superadmin/payouts`) | Ninguno |
| **Juegos activos** | Pokémon TCG, MTG, Riftbound | MTG, Riftbound, One Piece |

---

## 8. Backlog Priorizado de Incoherencias y Bugs Detectados (Insumo para SPEC-014)

### Severidad CRÍTICA / ALTA (Seguridad, Finanzas, Modelo de Negocio y Bugs Funcionales)

| ID | Área | Hallazgo Verificado | Archivo / Ruta |
| :---: | :--- | :--- | :--- |
| **H-01** | Seguridad PBAC | `ROLE_PERMISSIONS.COMPANY_OWNER` incluye `Permission.ACCOUNTING_READ`, el cual protege `POST /accounting/ledger/refund`, `POST /accounting/ledger/adjustment`, `GET /withdrawals/pending` y `approve/complete/reject` (operaciones exclusivas de Superadmin). Además `POST /subscriptions/renew/confirm` no tiene guard. | [`permissions.enum.ts:38`](file:///c:/Users/felix/Desktop/e-commerce/tienda-backend/src/auth/constants/permissions.enum.ts#L38), `accounting.controller.ts`, `withdrawals.controller.ts`, `subscriptions.controller.ts:45` |
| **H-02** | Arquitectura / Middleware | `middleware.ts` está en la raíz `tienda-front/middleware.ts` en lugar de `tienda-front/src/middleware.ts` (o `src/proxy.ts` en Next 16). Sin ello, la protección server-side por cookies y la cookie inicial `NEXT_LOCALE` pueden no ejecutarse. | [`tienda-front/middleware.ts`](file:///c:/Users/felix/Desktop/e-commerce/tienda-front/middleware.ts) |
| **H-03** | Operaciones POS / Pedidos | **6 ventas presenciales (`POS-*` / `POS-OFF-*`)** de BloodMoon aparecen en `/admin/orders` bajo `POR DESPACHAR` con courier `Starken`, y en `/my-account` del comprador figuran `"En preparación en tienda"` con texto de embalaje/tracking. | `/admin/orders`, `/my-account`, `pos.service.ts` / `payments.controller.ts` |
| **H-04** | Finanzas Tienda | BloodMoon muestra **`COMISIÓN TAPTRADE: 0% + IVA`** en `/admin/wallet` (F29), mientras `/admin/products` y `/superadmin/stores` muestran **`10% + IVA`** (probablemente `withdrawals.service.ts` lee el antiguo `SubscriptionPlan.commissionRate = 0%`). | `/admin/wallet`, `withdrawals.service.ts` |
| **H-05** | Finanzas Superadmin | `/superadmin/accounting` suma **37 UF (`$1.536.758`) de Suscripciones SaaS** en el cálculo F29, muestra comisión Marketplace **3%**, **Escrow (`$27.130`)** y **Transbank**. | [`tienda-front/src/app/superadmin/accounting/page.tsx`](file:///c:/Users/felix/Desktop/e-commerce/tienda-front/src/app/superadmin/accounting/page.tsx), `accounting.service.ts` |
| **H-06** | Legal / Comercial Público | `/sell-cards` promociona `"0% de comisión"` y `"suscripción fija mensual"`; `/privacy-policy` menciona **Transbank (Webpay Plus)** y **custodia de fondos**. | `/sell-cards`, `/privacy-policy` |
| **H-07** | Checkout / Código Muerto | `checkout/_components/index.tsx:343` conserva llamada viva a `POST /payments/process` (comentado en `payments.controller.ts:181-213`). | [`checkout/_components/index.tsx:343`](file:///c:/Users/felix/Desktop/e-commerce/tienda-front/src/app/(site)/(pages)/checkout/_components/index.tsx#L343) |
| **H-08** | Rutas Legacy Expuestas | `/superadmin/payouts` (retiros Webpay TEF con botones activos) y `/superadmin/config/plans` (CRUD de 6 planes UF) siguen accesibles por URL directa. | `/superadmin/payouts`, `/superadmin/config/plans` |
| **H-09** | Bug React / UI | Error real **`Hydration failed`** en `<MyAccount>` (avatar SSR `T` vs cliente `F`). | `/my-account` |
| **H-10** | Bug Moneda / Datos | **Carpeta de Venta (`/my-account?tab=sell-binder`)** muestra `$0,44 CLP` y **Radar (`/admin/sourcing`)** muestra `Ref: $0,22 CLP` (precios USD sin convertir etiquetados como `CLP`). En `/wishlist` aparecen cartas en stock a `$0 CLP` y `$3 CLP`. | `/my-account`, `/admin/sourcing`, `/wishlist` |
| **H-11** | Enlaces Rotos / Branding | Footer global `"Vender Cartas (Buylist)"` apunta a `/admin/buylist` (ruta admin) en vez de `/sell-cards`; Home CTA `"Crear Mi Tienda TCG"` apunta a `/signup` en vez de `/register-store`; `/shop-details` usa `mailto:soporte@tapmaster.cl`; `/superadmin/*` muestra `"TapMaster HQ"` y su botón `"Volver a la Tienda"` apunta a `/superadmin` en vez de `/`. | Footer, Home, `/shop-details`, `SuperAdminLayoutClient.tsx` |
| **H-12** | Copy Legacy en Panel Admin | `/admin/orders` (detalle) dice `ABONO TIENDA: 100% ÍNTEGRO ($0 COMISIÓN)` y `POR DESPACHAR (CUSTODIA)`; `/admin/profile` (sin MP) dice *"Opcional — cuenta central TapTrade"*; `/admin/transactions` etiqueta online como `WEBPAY / ONLINE`; `/admin/academy` habla de liquidaciones TEF y custodia. | `/admin/orders`, `/admin/profile`, `/admin/transactions`, `/admin/academy` |

### Severidad MEDIA (Seguridad Preventiva, PBAC, UX y Consistencia)

| ID | Área | Hallazgo Verificado |
| :---: | :--- | :--- |
| **H-13** | PBAC Backend (`AGENTS.md §5`) | `PATCH /payments/vendor-orders/:id/dispatch` usa solo `JwtAuthGuard` sin `@RequirePermissions(ORDERS_DISPATCH)`; `pos.controller.ts` y `auth.controller.ts` tienen condicionales manuales de rol (`sessionType`/`role`); ~15 controladores aún usan `RolesGuard` en vez de `PermissionsGuard`. |
| **H-14** | Seguridad de Configuración | Fallbacks inseguros hardcodeados si falta `JWT_SECRET` (`'fallback_secret'` en `mp-oauth.controller.ts`, `'taptrade_fallback_split_secret'` en `mp-webhook.service.ts`); contraseña por defecto `'TapTrade2026!'` en `stores.service.ts` y visible como placeholder en `/admin/team`; 3 archivos redeclaran `API_URL` con fallback a `localhost:3001`; `.env.example` incompleto (faltan variables MP, Scrydex, Google). |
| **H-15** | POS UX | En `/admin/pos` hay cartas con `$0 CLP` agregables al carro y el botón de debug **`Simular Corte`** está expuesto en la interfaz. |
| **H-16** | Theming Dual (`AGENTS.md §8`) | Los paneles `/admin/*` y `/superadmin/*` no tienen selector ni soporte de **Modo Claro** (colores oscuros fijos `bg-[#07090E]`/`text-white` en layouts y sidebars). |
| **H-17** | Google Sign-In Dev | En `http://localhost:3000/login`, Google GSI retorna `403` (`origin not allowed` para `localhost:3000`). |
| **H-18** | Visibilidad Menú vs. Guard | `AdminGuard` no bloquea rutas ocultas del sidebar para `BRANCH_MANAGER` ni `COMPANY_ADMIN` (salvo `/admin/wallet` para `BRANCH_MANAGER`); `/superadmin/config/supported-currencies` está activa pero sin enlace en el menú. |

### Severidad BAJA (Pulido UI, i18n y Datos)

| ID | Área | Hallazgo Verificado |
| :---: | :--- | :--- |
| **H-19** | i18n (`AGENTS.md §7`) | ~67 `showToast("literal")` y ~25 `throw new Error("literal")` hardcodeados; `menuData.ts` y `Sidebar.tsx` (`"Usuario"`) sin traducir; enums crudos en UI (`BUYLIST_TRADE`, `MANUAL_ADD`, `near_mint`, `damaged`, `ENABLED`, `PENDING`, `amount`, `value`, `FAILED`, `PAID`); botón del modal Importar Mazo dice `"Cerrar carrito"`. |
| **H-20** | Pulido Visual y Datos | Contadores de `/shop` y tienda muestran `"24 cartas encontradas"` (tamaño de página) en vez del total real; gráfico de `/shop-details` y métricas de `/admin/wishlist` y `/admin/sales` muestran `$` sin indicar `USD`; breadcrumb fijo en `RESUMEN GENERAL` en Admin y SuperAdmin; marca duplicada (`DragonShield` / `Dragon Shield`); H2 truncado en `/admin/login` (`"Bienvenido a tu"`); espacios faltantes en H1 de `/landing`, `/contact` y `/sell-cards`; falta tarjeta de Contabilidad en hub `/superadmin`; warnings de Recharts (`width(-1)/height(-1)`). |
