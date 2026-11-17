# Informe Técnico-Tributario y Contable para Revisión de Contador Auditor (SII Chile)

**Empresa:** TapTrade SpA  
**Giro / Actividad:** Marketplace Multi-Vendor de Cartas Coleccionables (TCG) y Plataforma SaaS con Punto de Venta (POS)  
**Jurisdicción:** Chile (Servicio de Impuestos Internos — SII, DL N° 825 sobre IVA y DL N° 824 sobre Impuesto a la Renta)  
**Propósito del Documento:** Presentar al Contador Auditor la arquitectura financiera, contable y tributaria implementada en el software de TapTrade para validar los asientos contables, la cláusula de mandato mercantil, la emisión de Documentos Tributarios Electrónicos (DTE) y la declaración mensual del Formulario 29 (F29).

---

## 1. Resumen Ejecutivo del Modelo de Negocio

**TapTrade** opera bajo un modelo híbrido compuesto por dos líneas de negocio claramente delimitadas:

1. **Marketplace Online (Intermediación Comercial con Mandato de Recaudación):**
   - Tiendas físicas y jurídicas independientes (formalizadas ante el SII en Primera Categoría) publican su propio inventario de cartas coleccionables y productos sellados en el catálogo web de TapTrade.
   - **TapTrade nunca adquiere la propiedad de las cartas ni actúa como revendedor.** Las cartas pertenecen en todo momento a cada tienda hasta su venta al comprador final.
   - Cuando un comprador realiza un pedido en la web, TapTrade recauda el pago centralizadamente a través de pasarelas electrónicas (Webpay Plus de Transbank o MercadoPago) actuando bajo un **Mandato de Recaudación por Cuenta de Terceros**.
   - Una vez que la tienda despacha el producto y se confirma la entrega (`DELIVERED`), el sistema libera el saldo líquido a favor de la tienda para ser transferido vía TEF bancaria mediante un **Lote de Liquidación (`WithdrawalRequest`)**.

2. **Software como Servicio (SaaS) y Punto de Venta Físico (POS Mostrador):**
   - TapTrade provee a las tiendas un sistema de gestión de inventario, sincronización de precios y terminal Punto de Venta (POS) para sus ventas presenciales en mostrador.
   - Por las ventas presenciales en el local de la tienda (**POS Mostrador**), el dinero (efectivo, transferencia o máquina Transbank propia de la tienda) ingresa **100% directo a la tienda** sin pasar por las cuentas bancarias de TapTrade.
   - TapTrade cobra a las tiendas una **suscripción mensual fija en UF + IVA** según el plan contratado.

---

## 2. Justificación Tributaria: ¿Por qué Intermediación (Mandato) y NO que las Tiendas le Facturen las Cartas a TapTrade?

Durante el diseño financiero se evaluaron dos alternativas para liquidar el dinero recaudado a las tiendas:
- **Alternativa Descartada (Modelo Reventa / Compraventa):** Que la tienda le emita una Factura Electrónica a TapTrade por el valor de las cartas vendidas para liberar su pago.
- **Alternativa Implementada (Modelo Intermediación / Mandato de Recaudación):** Que el dinero recaudado por las cartas se contabilice como un **Pasivo Transitorio (Fondos Recaudados por Cuenta de Terceros)** y que cada parte facture únicamente lo que le corresponde por ley.

### Tabla Comparativa para el Contador Auditor

| Criterio Tributario / Contable | Alternativa Descartada: "La Tienda le factura a TapTrade para cobrar" (Reventa) | Alternativa Implementada: "Intermediación con Mandato de Recaudación" |
|---|---|---|
| **Naturaleza Jurídica ante el SII** | **Compra y Reventa.** Si la tienda le factura las cartas a TapTrade, contablemente TapTrade está comprando mercadería y revendiéndola al consumidor final. | **Mandato Mercantil / Intermediación.** La venta de la carta ocurre entre la Tienda y el Comprador. TapTrade solo presta el servicio tecnológico y de recaudación. |
| **Base Imponible de PPM (Art. 84 LIR — Cód. 563 F29)** | **Inflada artificialmente.** TapTrade pagaría PPM mensual sobre el **100% del valor de todas las cartas vendidas** en la plataforma, descapitalizando su caja aunque su margen sea solo del 3%. | **Exacta y real.** TapTrade paga PPM exclusivamente sobre sus **ingresos propios netos** (su comisión del 3% + suscripciones SaaS en UF). |
| **Riesgo de Descalce Temporal de IVA (DL 825) a Fin de Mes** | **Crítico.** Si un cliente compra el 28 de un mes (generando IVA Débito para TapTrade en ese mes), pero el pedido se entrega y la tienda emite su factura a TapTrade el día 4 del mes siguiente, TapTrade queda **sin IVA Crédito en el primer mes** y debe financiar ese 19% de su propio bolsillo ante el SII. | **Nulo.** El IVA de la carta y del despacho pertenece desde el día 1 a la tienda vendedora. TapTrade solo declara el IVA Débito de su propia comisión y planes SaaS. |
| **Tope de Ingresos Régimen Pro-Pyme (Art. 14 D N°3 LIR)** | **Riesgo de exclusión.** Computa el 100% del GMV (*Gross Merchandise Value*) de terceros como ingresos brutos de TapTrade. | **Protegido.** Solo computan como ingresos de TapTrade las comisiones efectivamente percibidas o devengadas y las mensualidades SaaS. |
| **Bloqueos Operativos por Situación Tributaria del Vendedor** | Si el SII restringe temporalmente los folios de una tienda o la tienda emite una factura fuera del plazo de 8 días de acuse de recibo, TapTrade queda con pagos retenidos y contabilidad descuadrada. | La liquidación de fondos de terceros se respalda con el **Estado de Liquidación (`WithdrawalRequest`)** de órdenes entregadas y el comprobante bancario TEF, sin depender de que la tienda facture su propia mercadería a TapTrade. |
| **Responsabilidad Legal ante SERNAC (Ley N° 19.496)** | TapTrade figura como vendedor directo del bien físico ante el consumidor final. | La tienda es la vendedora directa del producto; TapTrade actúa como operador de plataforma intermediaria. |

---

## 3. Estructura de Cobros y Flujo Numérico de una Orden Online (Modelo V3.0)

En el Marketplace Online de TapTrade rigen los siguientes principios tributarios y comerciales:
1. **Precios Transparentes al Comprador (0% Sobrecargo al Checkout):**  
   El comprador final paga estrictamente el valor de los productos seleccionados más el costo del despacho:
   $$\text{Total Cobrado al Comprador} = \text{Subtotal Productos (IVA incluido)} + \text{Despacho (IVA incluido)}$$
   No se agregan líneas sorpresa de comisiones de plataforma ni recargos de pasarela en el pago del cliente.
2. **Precios Brutos con IVA Incluido (Ley N° 20.956 de Redondeo):**  
   Todos los precios publicados en catálogo incluyen el IVA (19%) de la tienda vendedora y están redondeados a la decena más cercana conforme a la ley chilena.
3. **Comisión de Intermediación Tecnológica a la Tienda (3.00% Neto + IVA):**  
   TapTrade cobra a la tienda vendedora una comisión del **3% neto más IVA (19%)** sobre las ventas generadas, la cual se retiene directamente de la liquidación en el libro mayor (*escrow ledger*). TapTrade emite a la tienda la **Factura Electrónica Afecta (Cód. 33)** por esta comisión, otorgándole crédito fiscal.

---

### Ejemplo Numérico de una Venta Online (`CheckoutPricingService`)
Supongamos que un comprador adquiere cartas de la **Tienda A** por **$100.000 CLP (Bruto)** con un despacho por **$3.690 CLP (Bruto)**, pagando mediante **Webpay Plus (Transbank)**:

| Concepto | Fórmula / Regla | Monto Neto (CLP) | IVA 19% (CLP) | Monto Bruto (CLP) | Destinatario Contable |
|---|---|---:|---:|---:|---|
| **1. Total Venta Tienda A (Productos + Envío)** | $100.000 + $3.690 | $87.134 | $16.556 | **$103.690** | **Venta de Tienda A (Boleta/Factura al Cliente)** |
| **2. Comisión TapTrade a la Tienda (3% Neto + IVA)** | 3% sobre $103.690 | $3.111 | $591 | **$3.702** | **Ingreso Propio TapTrade (Factura a Tienda A)** |
| **3. Abono Líquido a la Tienda en Billetera (Payout)** | (1) - (2) | — | — | **$99.988** | **Pasivo Mandato por Rendir a Tienda A** |
| **4. Costo Pasarela Transbank (2.29% + IVA aprox.)** | Retención peor caso Transbank | $2.375 | $451 | **$2.826** | **Costo Operacional Pasarela (Factura Transbank)** |
| **TOTAL COBRADO AL COMPRADOR (`amountToCharge`)** | Productos + Envío | — | — | **$103.690** | **Recaudado en Pasarela Webpay Plus** |

---

## 4. Contabilización Propuesta y Asientos Tipo (Libro Diario / Mayor)

El software de TapTrade cuenta con un **Libro Mayor Financiero Inmutable (`WalletTransaction`)** que registra cada operación sin sobrescribir saldos históricos. A continuación se presentan los asientos contables para validación del Contador Auditor utilizando el ejemplo anterior (**$103.690 cobrados en Webpay Plus**):

### Asiento 1: Recaudación de Venta Online y Devengo de Comisión
Cuando el comprador paga **$103.690** en Webpay Plus:
- **Disponible por cobrar a Transbank:** $100.864 (Total $103.690 menos $2.826 retenidos por Transbank).
- **Costo de procesamiento Transbank por facturar:** $2.826.
- **Pasivo por Fondos de Terceros por Rendir (Tienda A):** $99.988 (Saldo líquido exacto en su Wallet).
- **Ingreso Propio Neto de TapTrade (Comisión 3%):** $3.111.
- **IVA Débito Fiscal Propio de TapTrade (19% sobre comisión):** $591.

| Cuenta Contable | Naturaleza | Debe (CLP) | Haber (CLP) |
|---|---|---:|---:|
| Cuentas por Cobrar Pasarela (Transbank / MercadoPago) | Activo Circulante | $100.864 | |
| Costo de Procesamiento Pasarela por Facturar (Provisión) | Gasto / Activo Transitorio | $2.826 | |
| **a** Fondos por Rendir a Tiendas (Mandato Terceros — Tienda A) | **Pasivo Circulante** | | **$99.988** |
| **a** Ingresos por Comisiones de Marketplace | **Resultado Ganancia** | | **$3.111** |
| **a** IVA Débito Fiscal (Comisión TapTrade — F29 Cód. 538) | **Pasivo Impuesto** | | **$591** |
| *Glosa: Registro de orden online #ORD-XXX recaudada por mandato de Tienda A y comisión propia.* | | **$103.690** | **$103.690** |

### Asiento 2: Recepción de Factura Electrónica Mensual de Transbank
A fin de mes, Transbank emite a TapTrade SpA su Factura Electrónica Afecta por las comisiones de procesamiento retenidas ($2.375 Neto + $451 IVA = $2.826 Bruto):

| Cuenta Contable | Naturaleza | Debe (CLP) | Haber (CLP) |
|---|---|---:|---:|
| Gasto Comisiones Bancarias y Pasarela de Pago | Resultado Pérdida | $2.375 | |
| IVA Crédito Fiscal (Factura Transbank — F29 Cód. 520) | Activo Impuesto | $451 | |
| **a** Costo de Procesamiento Pasarela por Facturar (Provisión) | Activo Transitorio | | **$2.826** |
| *Glosa: Reconocimiento de Factura Electrónica de Transbank y uso de IVA Crédito Fiscal.* | | **$2.826** | **$2.826** |

### Asiento 3: Emisión de Factura de Comisión a la Tienda A (DTE Cód. 33)
TapTrade emite a fin de mes la Factura Electrónica Afecta por **$3.702 Bruto** ($3.111 Neto + $591 IVA) a la razón social y RUT de la Tienda A. Como el ingreso y el IVA débito ya se devengaron en el Asiento 1, la emisión del DTE respalda la operación ante el SII y le confiere a la tienda su derecho a **$591 de IVA Crédito Fiscal**.

### Asiento 4: Liquidación y Transferencia Bancaria (TEF) a la Tienda (`WithdrawalRequest`)
Cuando los pedidos pasan a estado `DELIVERED` y se ejecuta la transferencia bancaria (TEF) del lote de liquidación a la cuenta corriente de la **Tienda A** por **$99.988**:

| Cuenta Contable | Naturaleza | Debe (CLP) | Haber (CLP) |
|---|---|---:|---:|
| Fondos por Rendir a Tiendas (Mandato Terceros — Tienda A) | Pasivo Circulante | $99.988 | |
| **a** Banco Cuenta Corriente TapTrade SpA | Activo Disponible | | **$99.988** |
| *Glosa: Pago de Liquidación #LIQ-XXX a Tienda A según cartola bancaria y comprobante TEF.* | | **$99.988** | **$99.988** |

---

## 5. Esquema de Emisión de Documentos Tributarios Electrónicos (DTE)

1. **De la Tienda Vendedora al Comprador Final:**
   - La tienda emite su propia **Boleta Electrónica (Cód. 39 o 41)** o **Factura Electrónica (Cód. 33)** al comprador por el valor bruto total de los productos más el despacho (**$103.690** en el ejemplo).
   - El panel de la tienda en TapTrade entrega el desglose exacto de cada venta (`Neto: $87.134`, `IVA 19%: $16.556`, `Bruto: $103.690`) y un archivo CSV/Excel mensual para su contador.
2. **De TapTrade SpA a la Tienda Vendedora:**
   - TapTrade emite **Factura Electrónica Afecta (Cód. 33)** a la razón social de la tienda por:
     - La **Comisión de Marketplace retenida** ($3.111 Neto + $591 IVA = $3.702 en el ejemplo).
     - La **Suscripción Mensual SaaS en UF + IVA** contratada (Starter, Store, Mega Store, Enterprise).
   - Estas facturas constituyen **Gasto Aceptado e IVA Crédito Fiscal** para la tienda en su propio F29.
3. **Del Comprador Final:**
   - Como TapTrade no aplica cargos adicionales de servicio ni sobrecostos al comprador (0% recargo sorpresa), TapTrade **no emite boleta al comprador**, ya que toda la mercadería y el envío son facturados íntegramente por la tienda vendedora.
4. **De Transbank / MercadoPago a TapTrade SpA:**
   - La pasarela emite mensualmente su **Factura Electrónica Afecta (Cód. 33)** a TapTrade SpA por las tarifas de adquirencia retenidas, la cual TapTrade utiliza como **IVA Crédito Fiscal (Cód. 520 del F29)** y gasto operacional tributario.

---

## 6. Tratamiento del Punto de Venta Físico (POS Mostrador)

Las tiendas también utilizan el módulo **POS Mostrador (`/admin/pos`)** para registrar las ventas presenciales dentro de su local físico:
- **Flujo de Dinero:** El pago ocurre 100% en el mostrador de la tienda (Efectivo, Transferencia a la tienda o Máquina POS Transbank propia de la tienda). **Ningún peso de las ventas POS ingresa a la cuenta bancaria de TapTrade.**
- **Comisión de Transacción:** **0%** (TapTrade no cobra el 3% en ventas físicas de mostrador).
- **Aislamiento Contable:**
  - En el panel de **Contabilidad F29 del Superadministrador de TapTrade (`AccountingService`)**, todas las órdenes con origen `POS_IN_STORE` están **estrictamente excluidas** para no distorsionar la recaudación bancaria ni los impuestos de TapTrade.
  - En el panel de **Wallet y Reporte F29 de la Tienda (`/admin/wallet`)**, las ventas POS **sí se incluyen** identificadas como canal `POS_MOSTRADOR` con su cálculo de Neto (`Bruto / 1.19`) e IVA Débito (`19%`), para que el dueño de la tienda tenga consolidado todo el IVA que debe declarar en su propio F29 (Ventas Online + Ventas Mostrador).

---

## 7. Checklist de Preguntas y Validaciones para el Contador Auditor

Al reunirte con el Contador Auditor, entrégale este documento y pídele validar explícitamente los siguientes **6 puntos operativos**:

1. **Códigos de Actividad Económica (Giros SII) de TapTrade SpA:**
   - Confirmar los códigos de giro ante el SII para cubrir tanto la **edición/suscripción de software SaaS** (ej. *620100 / 620200 / 631100 - Portales Web y Procesamiento de Datos*) como el **servicio de intermediación/comisión en marketplace**.
2. **Validación de la Cláusula de Mandato Mercantil en los Términos y Condiciones:**
   - Revisar que el contrato digital de adhesión que aceptan las tiendas al registrarse establezca expresamente el **Mandato Mercantil de Recaudación** (Art. 233 y siguientes del Código de Comercio), dejando constancia de que TapTrade recauda en nombre y por cuenta de la tienda y que la tienda es la obligada a emitir la Boleta/Factura al comprador por la mercadería.
3. **Tratamiento del Costo de Pasarela de Pago (Transbank / Mercado Pago):**
   - Confirmar el registro contable del costo financiero de procesamiento retenido por Transbank (aprox. 2.29% + IVA) como gasto operacional y la acreditación de su IVA Crédito Fiscal (Cód. 520 del F29) para rebajar el IVA Débito mensual de TapTrade.
4. **Cuentas del Plan de Cuentas y Respaldo de Auditoría para la Cuenta de Pasivo "Fondos por Rendir a Tiendas":**
   - Confirmar que el reporte de **Lotes de Liquidación (`WithdrawalRequest`)** que genera el sistema (el cual vincula cada transferencia bancaria TEF con el ID exacto de las órdenes entregadas, el RUT de la tienda y la fecha de pago) cumple con todos los requisitos de trazabilidad para respaldar las salidas de banco ante una eventual fiscalización del SII.
5. **Validación de Códigos del Formulario 29 (F29) de TapTrade SpA:**
   - Confirmar los casilleros exactos donde se declararán:
     - **Facturas Electrónicas emitidas por Suscripciones SaaS y Comisiones a Tiendas** (Línea de Ventas y Servicios Afectos — Cód. 503 / Débito Cód. 502 y Cód. 538).
     - **Notas de Crédito Electrónicas emitidas por anulaciones o devoluciones** (Cód. 509 / 510).
     - **IVA Crédito Fiscal de Facturas de Transbank y proveedores tecnológicos** (Cód. 520).
     - **Base Imponible de PPM mensual** (Cód. 563 — calculada exclusivamente sobre los ingresos netos propios de comisiones y SaaS con descuentos deducidos).
     - **Pago Provisional Mensual determinado** (Cód. 115 — tasa 0.25% Régimen Pro-Pyme).
6. **Procedimiento para Devoluciones / Reembolsos (`REFUNDED`) en Cambio de Mes:**
   - Confirmar el protocolo operativo cuando una compra online pagada el día 29 de un mes se reembolsa el día 3 del mes siguiente (emisión de Nota de Crédito Electrónica Cód. 61 dentro del plazo legal para anular el IVA Débito de la comisión devuelta).

---

## 8. Tratamiento Tributario de Suscripciones SaaS y Descuentos Comerciales Multimes

### 8.1 Marco Legal Aplicable
1. **Deducción de Descuentos en la Base Imponible de IVA (DL N° 825, Art. 15 N° 1):**
   - El Artículo 15 N° 1 del Decreto Ley N° 825 sobre Impuesto a las Ventas y Servicios establece que para determinar la base imponible del IVA:  
     *"Se deducirán de la remuneración o precio los descuentos y bonificaciones otorgados a los compradores o beneficiarios del servicio coetáneamente con la facturación"*.
   - Por tanto, las rebajas del **10% (por pago semestral)** y del **20% (por pago anual)** otorgadas al momento de contratar o renovar la plataforma son **descuentos comerciales legítimos** que disminuyen directamente la Venta Neta afecta a IVA.
   - El Débito Fiscal (19%) debe calcularse exclusivamente sobre el **valor neto final convenido**, sin gravar la porción rebajada.

2. **Base Imponible del Pago Provisional Mensual - PPM (DL N° 824, Art. 84 Letra a):**
   - La base del PPM se compone de los **ingresos brutos percibidos o devengados que constituyan renta líquida imponible**, excluyendo el IVA y deduciendo los descuentos coetáneos otorgados.
   - En consecuencia, el PPM mensual (tasa 0.25% Régimen Pro-Pyme) se aplica sobre:
     $$\text{Base PPM} = \text{Comisiones Netas Marketplace} + \text{Ventas Netas SaaS con Descuento Deducido}$$

3. **Conversión y Exigibilidad en UF (Banco Central de Chile):**
   - Los precios de los planes se fijan en Unidades de Fomento (UF) para proteger el valor del servicio contra la inflación.
   - Conforme al Artículo 35 N° 9 de la Ley Orgánica Constitucional del Banco Central (Ley N° 18.840), la conversión de la UF a pesos chilenos se realiza al valor oficial publicado por el Banco Central (`mindicador.cl`) correspondiente al día del pago efectivo en la pasarela Webpay Plus.

### 8.2 Caso Práctico Numérico (Auditoría de Factura SaaS Anual)
Contratación de **Plan Store (3.5 UF/mes)** por un período de **12 meses** con UF fijada en **$41.350 CLP**:

| Etapa Contable | Cálculo en UF | Fórmula en CLP | Monto en CLP | Efecto en Formulario 29 (F29) |
|---|---|---|---:|---|
| **1. Subtotal Bruto Teórico** | $3.5 \times 12 = 42.0\text{ UF}$ | $42.0 \times \$41.350$ | $1.736.700 | Solo informativo de lista |
| **2. Descuento Comercial (20%)** | $42.0 \times 20\% = 8.4\text{ UF}$ | $8.4 \times \$41.350$ | -$347.340 | **Deducción legal según Art. 15 N° 1 DL 825** |
| **3. Venta Neta Facturada (Base Imponible)** | $42.0 - 8.4 = \mathbf{33.6\text{ UF}}$ | $33.6 \times \$41.350$ | **$1.389.360** | **Línea Ventas Propias Netas (Cód. 503 / Cód. 563 PPM)** |
| **4. IVA Débito Fiscal (19%)** | — | $\$1.389.360 \times 19\%$ | **$263.978** | **Débito Fiscal a declarar (Cód. 502 / Cód. 538)** |
| **5. Monto Total Pagado (Webpay Plus)** | — | $\$1.389.360 + \$263.978$ | **$1.653.338** | Ingreso bruto a cuenta corriente bancaria |

### 8.3 Asiento Contable Tipo: Cobro de Suscripción Anual Adelantada

| Cuenta Contable | Naturaleza | Debe (CLP) | Haber (CLP) |
|---|---|---:|---:|
| Banco Cuenta Corriente TapTrade SpA | Activo Circulante | $1.653.338 | |
| **a** Ingresos por Servicios SaaS (Planes de Plataforma) | **Resultado Ganancia** | | **$1.389.360** |
| **a** IVA Débito Fiscal (Factura Electrónica emitida a la Tienda) | **Pasivo Impuesto** | | **$263.978** |
| *Glosa: Facturación anual Plan Store con 20% descuento comercial según Art. 15 N° 1 DL 825.* | | **$1.653.338** | **$1.653.338** |


