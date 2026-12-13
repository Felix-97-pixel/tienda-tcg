---
name: browser-qa-verification
description: >-
  Runbook de pruebas funcionales y visuales interactivas en el navegador real después de implementar
  un SPEC-XXX o cualquier cambio de funcionalidad/UI en TapTrade. Activar obligatoriamente al finalizar
  la Fase 5 (VERIFY) de Spec-Driven Development o cuando el usuario pida probar un flujo en pantalla
  tomando control del navegador, solicitando credenciales por rol cuando el flujo requiera sesión.
---

# Verificación Interactiva en Navegador (Browser QA)

Esta skill define el procedimiento estándar para que el asistente tome control del navegador real (mediante el subagente `browser`) al finalizar cada `SPEC-XXX` o cambio funcional, validando en vivo que los flujos, formularios, modales, estados, Modo Claro/Oscuro y peticiones de red funcionen correctamente sin errores de consola.

---

## 1. Cuándo Activar Esta Skill
- **Al redactar todo `SPEC-XXX`:** Incluir siempre el apartado **"Plan de Pruebas Interactivas en Navegador (Browser QA)"** detallando rutas a probar, roles necesarios y verificaciones visuales.
- **Al finalizar la implementación (`Fase 5 — VERIFY`):** Inmediatamente después de que `tsc`, `nest build` y `jest` queden en verde, ejecutar las pruebas en navegador real para los flujos con impacto visual o interactivo.
- **A solicitud directa del usuario:** Cuando pida *"prueba esto en pantalla"*, *"revisa el flujo en el navegador"* o similar.

---

## 2. Protocolo Obligatorio de Credenciales y Roles

Antes de iniciar la navegación, identificar qué rol(es) exige el flujo modificado:

| Rol en TapTrade | Rutas típicas | Acción requerida |
| :--- | :--- | :--- |
| **Visitante (Anónimo)** | `/`, `/shop`, `/stores`, `/cart`, `/register-store`, `/landing` | No requiere credenciales; iniciar prueba directamente. |
| **Comprador (`USER`)** | `/my-account`, `/wishlist`, `/checkout`, campana de notificaciones | Solicitar credenciales de prueba al usuario (o pedirle iniciar sesión en la ventana abierta del navegador). |
| **Tienda (`ADMIN` / `COMPANY_OWNER` / `BRANCH_MANAGER` / `CASHIER`)** | `/admin/*` (inventario, subida masiva, carpetas, POS, pedidos, perfil) | Solicitar credenciales de cuenta de tienda (indicando si se requiere Dueño, Jefe de Sucursal o Cajero). |
| **Superadministrador (`SUPERADMIN`)** | `/superadmin/*` (tiendas, postulaciones, productos globales, contabilidad) | Solicitar credenciales de Superadmin al usuario. |

### Reglas Estrictas de Seguridad de Credenciales
1. **NUNCA adivinar, inventar ni reutilizar contraseñas de código/archivos.** Si el flujo requiere autenticación y no hay sesión activa en el navegador, **pausar y pedir las credenciales al usuario** (o invitarlo a iniciar sesión directamente en el navegador visible y avisar para continuar).
2. **NUNCA guardar contraseñas** en archivos del proyecto, artefactos, `.env`, scripts ni commits. Usarlas exclusivamente de forma efímera dentro de la sesión del navegador.
3. **Respetar controles de acceso y CAPTCHAs:** Nunca intentar evadir un login, permiso PBAC ni desafío anti-bot/CAPTCHA; si aparece uno, pausar y pedir al usuario que lo complete directamente en pantalla.
4. **Cuidado con dinero real en Producción:** En pruebas sobre `https://taptrade.cl` (producción), **NUNCA** completar pagos reales ni mutar datos productivos de tiendas reales sin confirmación explícita del usuario. Por defecto probar siempre en **`http://localhost:3000`** (salvo que el usuario pida explícitamente revisar producción en modo solo lectura).

---

## 3. Procedimiento Paso a Paso

### Paso 1 — Verificar Entorno y Pedir Credenciales (si aplica)
1. Confirmar la URL objetivo (por defecto `http://localhost:3000` si los servidores locales están arriba; si no, avisar o levantarlos solo si el usuario lo aprueba).
2. Si el flujo a probar requiere un rol autenticado (`USER`, `ADMIN` o `SUPERADMIN`), preguntar al usuario en un mensaje corto y directo:
   - Qué rol(es) necesita la prueba.
   - Si prefiere pasarte correo/clave de prueba para ese rol o iniciar sesión él mismo en el navegador.
   - Qué datos de prueba específicos quiere usar (ej. una carta, un mazo o una sucursal puntual) si aplica.

### Paso 2 — Ejecutar Pruebas Interactivas con el Subagente `browser`
Invocar al subagente `browser` con una lista clara y acotada de pasos basados en los Criterios de Aceptación (`CA-1..N`) del Spec:
1. Navegar a la(s) ruta(s) objetivo.
2. Si el subagente `browser` detecta redirección a `/login` o `/admin/login` y no se cuenta con sesión/credenciales, pausar y pedirlas al usuario, luego reanudar en la **misma pestaña** con `send_message` usando el `conversationId` del subagente existente.
3. Ejecutar el flujo real de punta a punta:
   - Interactuar con inputs, `SearchableSelect`, switches, modales, botones y estados de carga.
   - Validar los casos borde clave del `SPEC-XXX` (ej. mensajes de error, estado vacío, modal de confirmación, persistencia tras recargar página).
4. **Auditoría Visual y Técnica Obligatoria en Navegador:**
   - Probar la pantalla/modal tanto en **Modo Oscuro** como en **Modo Claro** (verificando contraste legible, textos visibles y ausencia de fondos hardcodeados).
   - Revisar la **Consola del navegador** (0 errores JS/React no controlados, 0 errores de hidratación, 0 claves `i18n` sin traducir tipo `MISSING_MESSAGE`).
   - Revisar la pestaña **Network** (0 respuestas `500`, `404` inesperados o llamadas duplicadas en bucle).
   - Probar un cambio de idioma (`es` -> `en` o `pt`) si se agregaron textos nuevos.

### Paso 3 — Reporte de Evidencia al Usuario
Al terminar el subagente `browser`, entregar al usuario un reporte conciso con:
- **Estado por Criterio de Aceptación (`CA-1..N`):** `PASS` / `FAIL` / `BLOCKED` (por ejemplo si faltaron credenciales o datos de prueba).
- **Modo Claro y Oscuro:** resultado visual verificado.
- **Consola y Red:** confirmación de 0 errores o detalle exacto del error encontrado (URL, status HTTP, mensaje).
- **Acción inmediata si algo falló:** si se detecta un bug real en pantalla, proponer el fix (o aplicarlo si es ajuste menor de 1–2 líneas) y re-verificar en la misma sesión de navegador.
