# Informe de costos y estimación COCOMO — AlertaSegura

**Proyecto:** AlertaSegura — prototipo de verificación criptográfica de alertas climáticas en el navegador (Bolivia)
**Propuesta de referencia:** *AlertaSegura_Propuesta_Definitiva_Seguridad_4_Semanas* (4 semanas, gates G1–G4, módulos M1–M5, pruebas P01–P16)
**Fecha de medición:** 24-nov-2026 · **Rama:** `feat/roles-admin-auditor`
**Periodo real de desarrollo:** 19-oct-2026 → 17-nov-2026 (30 días calendario, 166 commits)

> Todo número de tamaño sale del repositorio (se explica cómo en §2). Los supuestos económicos (salario, tipo de cambio, hosting)
> **no** salen del repo: están marcados como *supuesto* en §5 y se cambian en un solo lugar.

---

## 1. Resumen ejecutivo

| Concepto | Resultado |
| --- | --- |
| Tamaño del producto (código de producción) | **≈ 14,0 KSLOC** |
| Esfuerzo COCOMO básico (semi-acoplado) | **57,8 personas-mes** |
| Esfuerzo COCOMO intermedio (EAF = 0,931) | **53,9 personas-mes** |
| Duración COCOMO | **≈ 10,1 – 10,3 meses** con **≈ 5,3 – 5,6 personas** |
| Costo de personal estimado por COCOMO | **Bs 471 000 – 506 000** (≈ USD 68 000 – 73 000) |
| Duración y equipo reales | **1 mes**, 1 persona dirigiendo + equipo de agentes de IA |
| Costo total de la propuesta (referencial, §6) | **≈ Bs 528 000** con COCOMO / **≈ Bs 30 000 – 60 000** con el esfuerzo real |

**Lectura corta:** si este mismo sistema lo construyera un equipo humano tradicional, COCOMO dice ~10 meses y ~Bs 0,5 millones.
El proyecto se entregó en 1 mes porque el trabajo lo hicieron agentes de IA bajo supervisión (ver §7). El valor de COCOMO aquí
es **dimensionar** la propuesta y justificar su alcance, no predecir lo que costó realmente.

---

## 2. Medición del tamaño (entrada de COCOMO)

Método: líneas **no vacías** (sin contar blancos) de los archivos versionados **y** sin versionar aún, excluyendo `node_modules`,
`dist`, `docs/`, evidencias, lockfiles, imágenes y JSON. Se contó con `git ls-files -c -o --exclude-standard` + `grep -c -v '^\s*$'`.

| Componente | Ruta | Archivos | SLOC |
| --- | --- | ---: | ---: |
| API NestJS (auth, alertas, borradores, auditoría, confianza, usuarios) | `apps/api/src` | 58 | 3 605 |
| PWA React/Vite (TS/TSX) | `apps/web/src` | 50 | 3 603 |
| PWA — estilos | `apps/web/src/*.css` | 1 | 793 |
| Paquetes compartidos (`shared`, `verification`, `database/lab`) | `packages/*` | 43 | 3 530 |
| Esquema Prisma, semillas y migraciones SQL | `packages/database/prisma` | 14 | 1 044 |
| Servicio firmante aislado | `apps/signer` | 7 | 351 |
| CLI de confianza (manifiestos) | `tools/trust-cli` | 8 | 641 |
| Infraestructura (Compose, Docker) y otros | `infra/`, raíz | 12 | 474 |
| **Código de producción** | | **193** | **≈ 14 041** |
| Pruebas (unitarias, e2e, seguridad P01–P16, rendimiento) | `*.test.*`, `apps/api/test`, `tests/` | 86 | 14 120 |
| Scripts de informes, evidencias y video | `scripts/` | 21 | 4 605 |

**Criterio:** COCOMO estima el *producto entregable*, por eso la base es **14,04 KSLOC**. Las pruebas y los scripts de evidencia se
tratan como sensibilidad (§4.3), no como base. Tamaño *K* = 14,041.

---

## 3. Modelo y parámetros

### 3.1 Modo del proyecto: **semi-acoplado (semidetached)**

Mezcla de requisitos rígidos (criptografía ECDSA P-256, JCS RFC 8785, auditoría HMAC, WORM en base de datos) con un equipo
pequeño y entorno conocido. No es *orgánico* (hay seguridad crítica) ni *embebido* (no hay hardware ni restricciones de tiempo real).
Se muestran los tres modos como cota.

### 3.2 Ecuaciones (Boehm, 1981)

`E = a · K^b` (personas-mes) · `D = 2,5 · E^c` (meses) · `P = E / D` (personas) · `Costo = E · salario mensual`

| Modo | a | b | c |
| --- | ---: | ---: | ---: |
| Orgánico | 2,4 | 1,05 | 0,38 |
| **Semi-acoplado** | **3,0** | **1,12** | **0,35** |
| Embebido | 3,6 | 1,20 | 0,32 |

---

## 4. Resultados

### 4.1 COCOMO básico (K = 14,041)

| Modo | Esfuerzo (PM) | Duración (meses) | Personas | Costo (Bs, a Bs 8 750/PM) |
| --- | ---: | ---: | ---: | ---: |
| Orgánico | 38,5 | 10,0 | 3,8 | 336 500 |
| **Semi-acoplado** | **57,8** | **10,3** | **5,6** | **506 100** |
| Embebido | 85,7 | 10,4 | 8,3 | 750 200 |

### 4.2 COCOMO intermedio (semi-acoplado, `a = 3,0`, `b = 1,12`)

| Atributo | Nivel | Multiplicador | Justificación |
| --- | --- | ---: | --- |
| RELY — fiabilidad requerida | Alto | 1,15 | Un fallo de verificación implica una alerta falsa creída por ciudadanos |
| CPLX — complejidad | Alto | 1,15 | Criptografía, máquina de estados de verificación, cadena HMAC |
| ACAP — capacidad de analistas | Alto | 0,86 | Modelo de amenazas formal (T1–T11) y 16 pruebas definidas de antemano |
| MODP — prácticas modernas | Alto | 0,91 | TypeScript estricto, monorepo, pruebas automáticas, CI local |
| TOOL — herramientas | Alto | 0,90 | pnpm, Prisma, Vitest, Docker, agentes de IA |
| DATA, TIME, STOR, VIRT, TURN, AEXP, PCAP, VEXP, LEXP, SCED | Nominal | 1,00 | Sin evidencia para apartarse del nominal |

**EAF = 1,15 × 1,15 × 0,86 × 0,91 × 0,90 = 0,931**

| Esfuerzo (PM) | Duración (meses) | Personas | Costo (Bs, a Bs 8 750/PM) |
| ---: | ---: | ---: | ---: |
| **53,9** | **10,1** | **5,3** | **471 400** |

### 4.3 Sensibilidad al tamaño

| Base de tamaño | KSLOC | Esfuerzo semi-acoplado (PM) | Duración (meses) |
| --- | ---: | ---: | ---: |
| Solo núcleo TS/Prisma (sin CSS, infra, otros) | 12,8 | 52,0 | 10,0 |
| **Producción (base del informe)** | **14,0** | **57,8** | **10,3** |
| Producción + pruebas | 28,2 | 126,1 | 13,6 |

Las pruebas pesan tanto como el producto (14,1 KSLOC): la propuesta exige 16 pruebas de seguridad con evidencia, y eso es parte
del costo real aunque COCOMO clásico no lo cuente.

---

## 5. Supuestos económicos (editar aquí)

| Supuesto | Valor | Nota |
| --- | --- | --- |
| Salario base mensual desarrollador | Bs 7 000 | *Supuesto.* Perfil medio en Bolivia |
| Cargas sociales y beneficios | +25 % → **Bs 8 750 / persona-mes** | *Supuesto.* Costo cargado para el empleador |
| Horas por persona-mes COCOMO | 152 h | Estándar del modelo |
| Tipo de cambio | Bs 6,96 por USD | Oficial. Con otro tipo de cambio cambia solo la columna en USD |
| Hosting en producción (VPS + base gestionada) | USD 40 / mes | *Supuesto.* El prototipo corre en local con Docker |
| Dominio y certificado TLS | USD 15 / año | *Supuesto.* Let's Encrypt = 0 |
| Herramientas de IA / desarrollo | USD 100 / mes | *Supuesto.* **Completar con el gasto real** |
| Contingencia | 10 % | Sobre personal |

---

## 6. Presupuesto de la propuesta

### 6.1 Escenario A — COCOMO (equipo humano tradicional)

| Rubro | Cálculo | Bs |
| --- | --- | ---: |
| Personal (COCOMO intermedio) | 53,9 PM × 8 750 | 471 400 |
| Contingencia 10 % | | 47 100 |
| Hosting 10 meses | USD 40 × 10 × 6,96 | 2 800 |
| Dominio y TLS | USD 15 × 6,96 | 100 |
| Herramientas | USD 100 × 10 × 6,96 | 7 000 |
| **Total** | | **≈ 528 400** (≈ USD 75 900) |

### 6.2 Escenario B — ejecución real (1 persona + agentes, ~1 mes)

| Rubro | Cálculo | Bs |
| --- | --- | ---: |
| Personal: 1 persona dirigiendo, dedicación completa 1 mes | 1 × 8 750 | 8 750 |
| Herramientas de IA (≈ 1 mes; **completar con gasto real**) | USD 100–400 × 6,96 | 700 – 2 800 |
| Hosting/dominio (prototipo local) | 0 | 0 |
| **Total** | | **≈ 9 500 – 11 500** |

Si se valora el trabajo con una tarifa de consultor (≈ 3 meses-persona equivalentes de supervisión, integración y revisión),
el total sube a **Bs 30 000 – 60 000**. El rango es amplio porque **no se registraron horas reales**; ver limitaciones.

---

## 7. Comparación COCOMO vs. realidad

| Métrica | COCOMO | Real | Razón |
| --- | ---: | ---: | ---: |
| Duración | 10,1 meses | ≈ 1 mes | **≈ 10×** más rápido |
| Esfuerzo humano | 53,9 PM | ≈ 1 – 3 PM | **≈ 18 – 54×** menos |
| Productividad | 260 SLOC/PM | ≈ 4 700 – 14 000 SLOC/PM | — |

Por qué la diferencia (no es un error de COCOMO):

1. **Agentes de IA como mano de obra.** FORGE/CIPHER (subagentes) y shiro/moto (sesiones peer) escribieron la mayor parte del
   código; el humano diseña, revisa y aprueba gates. COCOMO asume programadores humanos a ~260 SLOC/PM.
2. **Frameworks que generan estructura**: NestJS, Prisma, React/Vite, Web Crypto. El código de plomería ya existe.
3. **Alcance de prototipo académico**: un solo país, sin integración con sistemas de protección civil, sin carga de producción real.
4. **COCOMO 81 es de una era distinta** (calibrado con proyectos de los 70–80); sobreestima proyectos modernos con bibliotecas.

La comparación sí sirve para argumentar valor: lo que un equipo de ~5 personas tardaría ~10 meses se entregó en 1 mes.

---

## 8. Cronograma COCOMO vs. propuesta

COCOMO reparte el esfuerzo en fases (distribución típica del modelo): plan/requisitos 6 %, diseño 16 %, codificación 56 %, integración
y pruebas 22 %. En la propuesta, esas fases se comprimieron en las 4 semanas así:

| Semana / Gate | Contenido | Equivale en COCOMO a |
| --- | --- | --- |
| S1 · G1 | Modelo de amenazas, base de datos, auth, RBAC | Requisitos + diseño + parte de codificación |
| S2 · G2 | Alertas, borradores, firma aislada, WORM | Codificación |
| S3 · G3 | Jerarquía de confianza, revocación, verificación en PWA | Codificación + integración |
| S4 · G4 | Auditoría HMAC, pruebas P01–P16, rendimiento, memoria | Integración y pruebas |

---

## 9. Limitaciones y riesgos de la estimación

- **No hay registro de horas reales.** El "esfuerzo real" de §6.2 y §7 es una estimación; si hay bitácora, reemplazarla.
- **SLOC no vacías ≠ SLOC lógicas.** No se descontaron comentarios ni código generado (migraciones SQL, `schema.prisma`); el tamaño real
  de lógica propia es algo menor, por lo que COCOMO tiende a sobreestimar levemente.
- **El árbol de trabajo está sin confirmar:** hay archivos modificados y nuevos sin commit (registro, recuperación, compartir alerta).
  Se midieron igualmente; en `main` el tamaño será menor hasta fusionarlos.
- **El PDF original de la propuesta no está en el repo.** Alcance y objetivos se tomaron de `docs/memoria/memoria-borrador.md`, que lo cita.
  Si la propuesta trae un presupuesto propio, hay que cotejarlo con §6.
- **Salario, tipo de cambio y hosting son supuestos** (§5). El tipo de cambio paralelo puede diferir del oficial.
- COCOMO 81 tiene error típico de ±25–30 % incluso con datos buenos.

---

## 10. Reproducibilidad

```bash
# SLOC de producción (ejemplo para la API)
git ls-files -c -o --exclude-standard 'apps/api/src/*.ts' | grep -v -E '\.(test|spec)\.ts$' | xargs cat | grep -c -v '^\s*$'

# COCOMO semi-acoplado (K en KSLOC)
node -e "const K=14.041,E=3.0*K**1.12,D=2.5*E**0.35;console.log(E.toFixed(1),D.toFixed(1),(E/D).toFixed(1))"
```

**Referencias:** B. Boehm, *Software Engineering Economics* (1981) — COCOMO básico e intermedio.
