export interface TourStep {
  targetSelector: string;
  fallbackPosition?: "top" | "bottom" | "left" | "right";
  title: string;
  instruction: string;
  tip?: string;
  scrollOffset?: number;
}

export interface TourDefinition {
  missionId: string;
  route: string;
  level: number;
  xp: number;
  title: string;
  steps: TourStep[];
}

export const ACADEMY_TOURS: Record<string, TourDefinition> = {
  M1_PROFILE: {
    missionId: "M1_PROFILE",
    route: "/admin/profile",
    level: 1,
    xp: 100,
    title: "Personaliza la Identidad y Mapa de tu Sucursal",
    steps: [
      {
        targetSelector: '[data-tour="store-logo-field"]',
        fallbackPosition: "bottom",
        title: "Logotipo Oficial de tu Tienda",
        instruction: "Sube el logo de tu tienda en alta resolución. La plataforma lo recorta automáticamente para que se vea impecable en la vitrina web.",
        tip: "Formatos recomendados: PNG o JPG con fondo transparente o sólido.",
      },
      {
        targetSelector: '[data-tour="store-identity-fields"]',
        fallbackPosition: "bottom",
        title: "Nombre Comercial y WhatsApp",
        instruction: "Completa el nombre oficial de la sucursal y el número de WhatsApp donde los jugadores podrán contactarte para coordinar compras o torneos.",
        tip: "El subdominio público es fijo por razones de SEO.",
      },
      {
        targetSelector: '[data-tour="store-location-picker"]',
        fallbackPosition: "top",
        title: "Ubicación GPS en el Mapa Interactivo",
        instruction: "Busca la dirección de tu local y mueve el pin GPS para guardar las coordenadas exactas de retiro y visita en el mapa de tiendas.",
        tip: "Asegúrate de que el pin quede exactamente sobre la entrada de tu local físico.",
      },
      {
        targetSelector: '[data-tour="store-save-btn"]',
        fallbackPosition: "top",
        title: "Guarda tus Cambios en Vivo",
        instruction: "Haz clic en 'Guardar Cambios' para persistir la configuración en la base de datos de tu tienda.",
        tip: "¡Al guardar habrás completado exitosamente esta misión de onboarding!",
      },
    ],
  },

  M2_GAMES: {
    missionId: "M2_GAMES",
    route: "/admin/games",
    level: 1,
    xp: 100,
    title: "Activa los Juegos TCG que Trabaja tu Tienda",
    steps: [
      {
        targetSelector: '[data-tour="games-pills-selector"]',
        fallbackPosition: "bottom",
        title: "Franquicias de Cartas Coleccionables",
        instruction: "Haz clic sobre las píldoras de cada juego que trabajas (Magic, Pokémon, One Piece, Yu-Gi-Oh!, Lorcana, etc.) para dejarlas en rojo activo.",
        tip: "Si no activas al menos un juego, el módulo de Devaluaciones no te permitirá configurar porcentajes.",
      },
      {
        targetSelector: '[data-tour="games-save-btn"]',
        fallbackPosition: "top",
        title: "Confirma los Juegos Activos",
        instruction: "Pulsa el botón 'Guardar Cambios' para habilitar estos juegos en tu catálogo, POS y motor cambiario.",
      },
    ],
  },

  M3_RATES: {
    missionId: "M3_RATES",
    route: "/admin/currencies",
    level: 1,
    xp: 100,
    title: "Configura tu Dólar por Juego y Reglas de Devaluación",
    steps: [
      {
        targetSelector: '[data-tour="add-exchange-rate-btn"]',
        fallbackPosition: "bottom",
        title: "Añadir Tasa de Cambio",
        instruction: "Haz clic aquí para definir a cuántos pesos chilenos (CLP) equivale 1 USD para la venta de cartas singles de cada juego.",
        tip: "Esta tasa también controla automáticamente los avalúos de Trade-In en tu mesón.",
      },
      {
        targetSelector: '[data-tour="currencies-table"]',
        fallbackPosition: "top",
        title: "Tasas de Cambio Configuradas",
        instruction: "Revisa los valores de venta, el porcentaje pagado en Efectivo (ej. 50%) y el porcentaje bonificado en Crédito de Tienda (ej. 70%).",
      },
      {
        targetSelector: '[data-tour="currencies-devaluations-link"]',
        fallbackPosition: "top",
        title: "Reglas de Estado (Devaluaciones)",
        instruction: "Haz clic para acceder al motor de condición y ajustar los deslizadores de Near Mint, Lightly Played o idiomas.",
      },
    ],
  },

  M4_SHIPPING: {
    missionId: "M4_SHIPPING",
    route: "/admin/shipping",
    level: 1,
    xp: 100,
    title: "Define tu Comuna de Origen y Retiro en Local",
    steps: [
      {
        targetSelector: '[data-tour="origin-commune-select"]',
        fallbackPosition: "bottom",
        title: "Comuna de Origen de Envíos",
        instruction: "Selecciona tu Región y Comuna obligatorias. Las APIs de Starken y Chilexpress las requieren para cotizar fletes por distancia.",
        tip: "Si no defines comuna, el sistema solo podrá aplicar tarifas planas de respaldo.",
      },
      {
        targetSelector: '[data-tour="pickup-toggle-switch"]',
        fallbackPosition: "bottom",
        title: "Retiro en Tienda Física ($0)",
        instruction: "Activa el interruptor para que tus clientes puedan comprar online y retirar presencialmente sin costo de despacho.",
      },
      {
        targetSelector: '[data-tour="shipping-couriers-cards"]',
        fallbackPosition: "top",
        title: "Couriers Nacionales",
        instruction: "Activa Starken o Chilexpress y define la tarifa de respaldo para contingencias.",
      },
      {
        targetSelector: '[data-tour="shipping-save-btn"]',
        fallbackPosition: "top",
        title: "Guardar Ajustes de Logística",
        instruction: "Pulsa para guardar tus reglas de envío y retiro para el checkout público.",
      },
    ],
  },

  M5_BANK: {
    missionId: "M5_BANK",
    route: "/admin/wallet",
    level: 1,
    xp: 100,
    title: "Registra tu Ficha Tributaria SII y Cuenta Bancaria",
    steps: [
      {
        targetSelector: '[data-tour="open-tax-bank-modal-btn"]',
        fallbackPosition: "bottom",
        title: "Ficha Tributaria & Cuenta Bancaria",
        instruction: "Abre este modal para registrar el RUT de tu holding, razón social y los datos de tu cuenta bancaria para recibir liquidaciones TEF.",
        tip: "Sin cuenta bancaria registrada no podrás solicitar transferencias de pedidos online completados.",
      },
      {
        targetSelector: '[data-tour="wallet-balances-card"]',
        fallbackPosition: "bottom",
        title: "Saldos en Custodia vs. Disponibles",
        instruction: "El saldo en custodia resguarda el dinero mientras el pedido está en camino. Cuando el cliente recibe el paquete, se libera a saldo disponible.",
      },
    ],
  },

  M6_FIRST_SKU: {
    missionId: "M6_FIRST_SKU",
    route: "/admin/products",
    level: 2,
    xp: 150,
    title: "Carga y Publica tus Primeras Cartas o Sellados",
    steps: [
      {
        targetSelector: '[data-tour="btn-add-product"]',
        fallbackPosition: "bottom",
        title: "Añadir Primer Producto",
        instruction: "Haz clic para abrir el catálogo maestro oficial conectado con Scryfall y bases de datos TCG.",
      },
      {
        targetSelector: '[data-tour="products-search-filters"]',
        fallbackPosition: "bottom",
        title: "Buscador y Filtros de Catálogo",
        instruction: "Filtra por juego, edición o escribe el nombre de la carta para encontrarla rápidamente.",
      },
      {
        targetSelector: '[data-tour="products-publish-switch"]',
        fallbackPosition: "left",
        title: "Publicar Cartas en tu Vitrina",
        instruction: "¡Paso crítico! Toda carta nueva se guarda inicialmente como 'Pausada' por seguridad. Activa este switch verde para hacerla visible a los compradores.",
      },
    ],
  },

  M7_PRICE_SYNC: {
    missionId: "M7_PRICE_SYNC",
    route: "/admin/price-sync",
    level: 2,
    xp: 150,
    title: "Sincroniza tus Precios contra TCGPlayer o Mercado Local",
    steps: [
      {
        targetSelector: '[data-tour="sync-game-select"]',
        fallbackPosition: "bottom",
        title: "Selecciona el Juego TCG",
        instruction: "Elige la franquicia cuyas cartas deseas actualizar en lote.",
      },
      {
        targetSelector: '[data-tour="sync-expansions-multiselect"]',
        fallbackPosition: "bottom",
        title: "Marca al menos una Expansión",
        instruction: "Selecciona las ediciones en el selector múltiple para que el sistema calcule la vista previa.",
        tip: "Si no marcas ninguna expansión, la tabla mostrará 0 cartas afectadas.",
      },
      {
        targetSelector: '[data-tour="sync-benchmark-source"]',
        fallbackPosition: "bottom",
        title: "Elige la Fuente de Referencia",
        instruction: "Selecciona entre Mercado USA (TCGPlayer USD multiplicado por tu tasa) o Mercado Local chileno.",
      },
      {
        targetSelector: '[data-tour="btn-execute-sync"]',
        fallbackPosition: "top",
        title: "Sincronizar y Publicar Precios",
        instruction: "Haz clic para aplicar los precios actualizados a todo tu inventario seleccionado.",
      },
    ],
  },

  M8_POS_SHIFT: {
    missionId: "M8_POS_SHIFT",
    route: "/admin/pos",
    level: 2,
    xp: 150,
    title: "Abre tu Primer Turno de Caja en el POS Mostrador",
    steps: [
      {
        targetSelector: '[data-tour="btn-open-shift"]',
        fallbackPosition: "bottom",
        title: "Abrir Turno de Caja",
        instruction: "Pulsa aquí para ingresar el monto en efectivo de sencillo para vueltos y abrir el turno de atención.",
      },
      {
        targetSelector: '[data-tour="pos-top-bar"]',
        fallbackPosition: "bottom",
        title: "Control de Caja y Operador",
        instruction: "Visualiza el tiempo de turno abierto y el arqueo en vivo de ventas en efectivo.",
      },
    ],
  },

  M9_POS_SALE: {
    missionId: "M9_POS_SALE",
    route: "/admin/pos",
    level: 2,
    xp: 150,
    title: "Realiza una Venta Presencial o Recepción Trade-In",
    steps: [
      {
        targetSelector: '[data-tour="pos-mode-switch"]',
        fallbackPosition: "bottom",
        title: "Modo Vender vs. Trade-In",
        instruction: "Alterna entre 'Vender' para cobrar a clientes o 'Comprar / Trade-In' para recibir cartas de jugadores para tu inventario.",
      },
      {
        targetSelector: '[data-tour="pos-search-input"]',
        fallbackPosition: "bottom",
        title: "Búsqueda Rápida o Código de Barras",
        instruction: "Escanea con pistola lectora USB o presiona F2 para buscar cartas por nombre en el catálogo con stock.",
      },
      {
        targetSelector: '[data-tour="pos-cart-checkout-btn"]',
        fallbackPosition: "left",
        title: "Cobrar con 0% de Comisión",
        instruction: "Presiona F10 o Cobrar para seleccionar Efectivo, Tarjeta POS o Crédito de Tienda e imprimir ticket térmico.",
      },
    ],
  },

  M10_DISPATCH: {
    missionId: "M10_DISPATCH",
    route: "/admin/orders",
    level: 2,
    xp: 150,
    title: "Domina el Despacho Online y el Protocolo TapTrade Shield",
    steps: [
      {
        targetSelector: '[data-tour="order-tab-pending"]',
        fallbackPosition: "bottom",
        title: "Pestaña 'Por Despachar'",
        instruction: "Aquí se agrupan las ventas online confirmadas pendientes de empaque y seguimiento.",
      },
      {
        targetSelector: '[data-tour="orders-table-list"]',
        fallbackPosition: "top",
        title: "Despacho con Evidencia Antifraude",
        instruction: "Abre el pedido y sube las 3 fotos de TapTrade Shield (Contenido, Protección y Paquete cerrado) para envíos de $10.000 o más.",
      },
    ],
  },

  M11_BUYLIST: {
    missionId: "M11_BUYLIST",
    route: "/admin/buylist",
    level: 3,
    xp: 200,
    title: "Publica tu Lista de Compra (Buylist) Automatizada",
    steps: [
      {
        targetSelector: '[data-tour="btn-add-buylist-item"]',
        fallbackPosition: "bottom",
        title: "+ Añadir a Buylist",
        instruction: "Agrega cartas que tu tienda busca activamente y define el precio a pagar en Efectivo y en Crédito de Tienda.",
      },
      {
        targetSelector: '[data-tour="buylist-items-table"]',
        fallbackPosition: "top",
        title: "Catálogo Buylist Público",
        instruction: "Los coleccionistas pueden consultar tu lista en la web y acudir a tu tienda sabiendo exactamente cuánto recibirán.",
      },
    ],
  },

  M12_RADARS: {
    missionId: "M12_RADARS",
    route: "/admin/sourcing",
    level: 3,
    xp: 200,
    title: "Captura Cartas y Clientes con el Radar P2P y Wishlist Leads",
    steps: [
      {
        targetSelector: '[data-tour="sourcing-region-filter"]',
        fallbackPosition: "bottom",
        title: "Filtro Regional",
        instruction: "Filtra las carpetas de venta de jugadores de tu misma región para abastecerte localmente sin fletes caros.",
      },
      {
        targetSelector: '[data-tour="sourcing-cards-grid"]',
        fallbackPosition: "top",
        title: "Contacto Directo por WhatsApp",
        instruction: "Haz clic en el icono de WhatsApp en cualquier fila para abrir un chat directo con el coleccionista y proponerle compra en dinero o crédito.",
      },
    ],
  },

  M13_COUPONS: {
    missionId: "M13_COUPONS",
    route: "/admin/coupons",
    level: 3,
    xp: 200,
    title: "Lanza tu Primera Campaña con Cupones o Crédito de Tienda",
    steps: [
      {
        targetSelector: '[data-tour="btn-create-coupon"]',
        fallbackPosition: "bottom",
        title: "+ Crear Cupón Promocional",
        instruction: "Crea códigos promocionales (ej. TORNEO10) para premiar a jugadores o impulsar ventas en fechas especiales.",
      },
      {
        targetSelector: '[data-tour="coupons-table-list"]',
        fallbackPosition: "top",
        title: "Listado de Cupones",
        instruction: "Monitorea la vigencia y porcentaje de descuento de tus campañas de marketing.",
      },
    ],
  },

  M14_TEAM: {
    missionId: "M14_TEAM",
    route: "/admin/team",
    level: 3,
    xp: 200,
    title: "Delega Operaciones Creando Accesos para Cajeros o Encargados",
    steps: [
      {
        targetSelector: '[data-tour="btn-invite-member"]',
        fallbackPosition: "bottom",
        title: "+ Invitar Miembro a Sucursal",
        instruction: "Crea accesos seguros para tus cajeros. Ellos podrán cobrar en mesón y despachar pedidos sin ver tu billetera corporativa ni cuentas bancarias.",
      },
      {
        targetSelector: '[data-tour="team-members-table"]',
        fallbackPosition: "top",
        title: "Equipo y Roles Activos",
        instruction: "Administra y revoca credenciales de tu personal en cualquier momento.",
      },
    ],
  },

  M15_FINANCE_F29: {
    missionId: "M15_FINANCE_F29",
    route: "/admin/wallet",
    level: 3,
    xp: 200,
    title: "Ejecuta una Liquidación Bancaria y Descarga tu Libro F29",
    steps: [
      {
        targetSelector: '[data-tour="wallet-escrow-breakdown"]',
        fallbackPosition: "bottom",
        title: "Desglose Financiero de Custodia",
        instruction: "Revisa los pedidos completados cuyos fondos ya están listos para ser transferidos a tu cuenta bancaria registrada.",
      },
      {
        targetSelector: '[data-tour="btn-request-payout"]',
        fallbackPosition: "bottom",
        title: "Solicitar Liquidación Bancaria TEF",
        instruction: "Pulsa para pedir la transferencia de fondos directamente a la cuenta corporativa de tu holding.",
      },
      {
        targetSelector: '[data-tour="f29-summary-block"]',
        fallbackPosition: "top",
        title: "Libro de Ventas F29 para tu Contador",
        instruction: "Descarga el CSV mensual consolidado que desglosa ventas online y mesón POS con neto e IVA 19% para el SII.",
      },
    ],
  },
};
