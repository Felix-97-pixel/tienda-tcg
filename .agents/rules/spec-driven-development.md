---
name: Spec-Driven Development (SDD)
description: Regla obligatoria para diseñar planes de implementación mediante Especificaciones Formales (SDD) con invariantes, contratos técnicos, criterios de aceptación y aprobación previa antes de escribir código.
---

# Regla de Trabajo: Spec-Driven Development (SDD)

**PROPÓSITO:** Garantizar que cada nueva funcionalidad, refactorización o corrección compleja de errores se diseñe con rigor arquitectónico, evidencia real del código y criterios verificables **antes** de modificar archivos o esquemas de base de datos, evitando retrabajo, regresiones y supuestos erróneos.

---

## 1. Cuándo es Obligatorio Aplicar SDD
El asistente **DEBE** crear una especificación formal (`SPEC-XXX`) antes de escribir código cuando la solicitud implique cualquiera de los siguientes casos:
- Nuevas funcionalidades (backend, frontend o full-stack).
- Cambios en base de datos (`prisma/schema.prisma`, migraciones SQL o diccionario de datos).
- Integraciones externas (pagos, webhooks, OAuth, APIs de terceros).
- Refactorizaciones que afecten 3 o más archivos o flujos críticos de negocio (checkout, inventario, POS, contabilidad F29, autenticación/permisos).
- Corrección de errores complejos, fallos de esquema o incidentes multi-capa.

**Excepciones (no requiere documento SDD formal):**
- Preguntas puras o consultas explicativas sin edición de código.
- Cambios triviales de 1 a 2 líneas (typos, ajustes mínimos de texto o estilos puntuales sin impacto arquitectónico).

---

## 2. Ciclo de Vida Estricto (`SPEC → REVIEW → IMPLEMENT → VERIFY`)

### Fase 1 — Investigación Basada en Evidencia (*Evidence-First*)
Antes de redactar la especificación, el asistente **DEBE** inspeccionar el estado real del proyecto:
1. Leer los archivos relevantes del código actual (prohibido inventar nombres de endpoints, campos o componentes).
2. Consultar [`prisma/schema.prisma`](file:///c:/Users/felix/Desktop/e-commerce/tienda-backend/prisma/schema.prisma) y [`docs/DICCIONARIO_DE_DATOS.md`](file:///c:/Users/felix/Desktop/e-commerce/docs/DICCIONARIO_DE_DATOS.md) si hay impacto en datos.
3. Verificar permisos en [`permissions.enum.ts`](file:///c:/Users/felix/Desktop/e-commerce/tienda-backend/src/auth/constants/permissions.enum.ts) y diccionarios `i18n` (`es`, `en`, `pt`).
4. Si se trata de un error, verificar la causa raíz real (logs, queries, diff de BD en modo solo lectura o respuesta HTTP).

### Fase 2 — Redacción del Documento de Especificación (`SPEC-XXX`)
El asistente **DEBE** generar un artefacto Markdown estructurado (`sdd_<nombre_corto>.md`) solicitando revisión del usuario (`RequestFeedback: true`, `UserFacing: true`) con las siguientes secciones obligatorias:

1. **Encabezado:** ID (`SPEC-XXX`), estado (`DRAFT -> REVIEW`) y objetivo de negocio claro.
2. **Alcance Explícito:**
   - **In-Scope:** Qué se construye o corrige exactamente.
   - **Out-of-Scope:** Qué queda fuera de esta iteración para evitar expansión descontrolada (*scope creep*).
3. **Diagnóstico / Contexto Verificado:** Evidencia concreta del estado actual con enlaces a archivos y líneas exactas.
4. **Invariantes del Dominio (`INV-1..N`):** Reglas inviolables de negocio, integridad de datos, seguridad, rendimiento y cumplimiento de `AGENTS.md`.
5. **Flujo o Arquitectura (`mermaid`):** Diagrama claro de secuencia, flujo o estados que visualice cómo interactúan las piezas.
6. **Contratos Técnicos:**
   - **Base de Datos:** Cambios 100% aditivos, migraciones SQL idempotentes (`IF NOT EXISTS`), actualización de `docs/DICCIONARIO_DE_DATOS.md` y protocolo obligatorio de Neon Branching (`prisma-safety.md`).
   - **Backend / API:** Rutas, métodos HTTP, DTOs, guards PBAC (`@UseGuards(JwtAuthGuard, PermissionsGuard)` + `@RequirePermissions`) y reglas de negocio.
   - **Frontend / UI:** Páginas/componentes afectados, carga diferida (`next/dynamic`), iconos centralizados (`Icons.tsx`), tokens semánticos Modo Claro/Oscuro (`var(--tt-*)`) y claves `i18n` en `es`, `en` y `pt`.
7. **Plan de Implementación por Fases:** Pasos ordenados y archivos exactos a crear o modificar.
8. **Criterios de Aceptación Verificables (`CA-1..N`):** Tabla BDD (Escenario → Resultado Esperado) que define objetivamente cuándo el trabajo está terminado.
9. **Plan de Pruebas Interactivas en Navegador (Browser QA — `browser-qa-verification`):** Apartado obligatorio que indica las rutas a abrir en el navegador real, el flujo paso a paso a probar en pantalla, los roles requeridos (`Visitante`, `Comprador`, `Admin Tienda`, `Superadmin` — solicitando credenciales al usuario cuando se requiera sesión) y las verificaciones de Modo Claro/Oscuro, consola y red.
10. **Decisiones Abiertas / Confirmaciones Requeridas:** Toda ambigüedad de negocio o riesgo operativo debe quedar explícita para validación del usuario antes de ejecutar.

### Fase 3 — Puerta de Aprobación Humana (`REVIEW`)
- **PROHIBIDO IMPLEMENTAR SIN APROBACIÓN:** Cuando se genera un `SPEC-XXX`, el asistente debe detenerse y esperar el visto bueno explícito del usuario (o su respuesta a las decisiones abiertas) antes de modificar código o ejecutar cambios en base de datos.

### Fase 4 — Implementación Fiel al Spec (`IMPLEMENT`)
- Ejecutar el plan fase por fase manteniendo trazabilidad de progreso.
- Si durante la implementación surge una restricción no prevista que cambie un contrato o invariante del Spec, informarlo al usuario antes de desviarse.
- Evitar dependencias circulares entre módulos utilitarios (mantener utilidades puras como módulos hoja).

### Fase 5 — Verificación contra Criterios de Aceptación (`VERIFY`)
Antes de dar por finalizada la tarea, el asistente debe validar cada criterio `CA-1..N`:
- **Backend:** `npx tsc --noEmit`, `npm run build` (`nest build`), tests unitarios (`npx jest`) cubriendo los nuevos invariantes y `npm run db:check-drift` si hubo cambios de BD.
- **Frontend:** `npx tsc --noEmit` (y `npm run build` cuando no haya un servidor `next dev` activo que pueda sufrir colisión en `.next/`; si se corre `next build` con `next dev` activo, advertir explícitamente reiniciar `npm run dev` limpiando `.next`).
- **Pruebas Interactivas en Navegador (`browser-qa-verification`):** Cuando el cambio tenga impacto en interfaz o flujo de usuario, activar la skill [`.agents/skills/browser-qa-verification/SKILL.md`](file:///c:/Users/felix/Desktop/e-commerce/.agents/skills/browser-qa-verification/SKILL.md) para tomar el control del navegador real y probar el flujo completo (solicitando al usuario las credenciales de los roles necesarios si el flujo requiere iniciar sesión, verificando Modo Claro/Oscuro, consola y red).
- Reportar con precisión qué se verificó, qué archivos se modificaron (con enlaces) y cualquier paso pendiente del usuario.

---

## 3. Cumplimiento Transversal Obligatorio
Toda especificación SDD debe validar explícitamente que respeta las 8 directivas base del proyecto en [`AGENTS.md`](file:///c:/Users/felix/Desktop/e-commerce/AGENTS.md):
1. `git-no-push.md` (prohibido `git push`).
2. `prisma-safety.md` (cero comandos destructivos y Neon Branching obligatorio en Producción).
3. `ui-icons.md` (cero emojis y cero SVGs inline; todo en `Icons.tsx`).
4. `database-anti-duplication.md` (consulta previa y actualización de `DICCIONARIO_DE_DATOS.md`).
5. `backend-pbac-authorization.md` (permisos declarativos PBAC).
6. `frontend-performance.md` (caché de metadatos, guards sin red, `next/dynamic`).
7. `i18n-standard.md` (cero strings hardcodeados y paridad `es`/`en`/`pt`).
8. `ui-theming-light-dark.md` (soporte nativo Claro y Oscuro con variables `--tt-*`).
