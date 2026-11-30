# Módulo innovador — alerta verificable por enlace o QR

**Problema.** Las alertas falsas circulan por WhatsApp, Facebook o afiches, y quien las recibe no puede saber si son
auténticas. AlertaSegura ya firma cada alerta; este módulo lleva esa firma **con** la alerta, hasta cualquier canal.

## Cómo funciona

1. En el detalle de una alerta, «Compartir esta alerta verificable» ofrece **Copiar enlace**, **Compartir…** (si el
   navegador lo permite) y un **código QR**.
2. El enlace es `https://<host>/v#1~<alerta>~<estado>~<eventos>`. Cada pieza es el sobre firmado tal como lo emitió el
   firmante (`payload.firma.key_id`, base64url). Va en el *fragmento* (`#`): el navegador **no lo envía al servidor**.
3. Quien lo abre (o pega en `/v`) obtiene la verificación en **su** navegador, con la raíz anclada en la PWA y su propio
   manifiesto de confianza. El texto compartido **no trae claves ni manifiesto**: no puede añadir confianza.
4. `hash_payload` no viaja; se recalcula sobre los bytes recibidos. La firma y los demás controles son los de siempre
   (`verifyAlerta`), con los mismos 6 estados.

## Qué garantiza y qué no

| Situación | Resultado |
| --- | --- |
| Alerta auténtica, con red | Se piden al servidor los eventos y el estado actuales y se verifican: **VIGENTE** o **CANCELADA** |
| Mensaje alterado | **MANIPULADA**; el contenido no se muestra |
| Firmada con una clave que no está en el manifiesto | **NO CONFIABLE**; el contenido no se muestra |
| Enlace al que le quitaron la cancelación | Con red, el estado lo trae el servidor: **CANCELADA** |
| Sin red, con el manifiesto ya guardado | Autentica la firma, pero **NO COMPROBABLE**: sin red no se confirma la vigencia |
| Sin red y sin manifiesto guardado | **NO COMPROBABLE** |
| Texto que no es una alerta compartida | Se rechaza (formato, versión, caracteres y tamaño máximo de 8192) |

Límites conocidos:

- El estado firmado caduca a los 10 minutos: el enlace lo incluye, el QR **no** (para que un afiche no caduque y el QR
  sea más chico). Un QR impreso confirma autenticidad; la vigencia se confirma al abrirlo con red.
- Un QR admite ≈2,9 KB. Una alerta habitual (< 2 KB) cabe; una con el mensaje máximo de 1000 caracteres de 2 bytes mide
  ≈3,3 KB y solo cabe como enlace (la pantalla lo avisa). Probado: QR hasta la versión 39 decodificado con `jsqr`.
- Para verificar sin red, el dispositivo debió ver el manifiesto al menos una vez; abrir un enlace con red lo guarda.
- Un enlace sin cancelación y **sin red** no puede saber que la alerta se canceló: por eso nunca aparece VIGENTE.

## Dónde está

- Formato y validación: `packages/verification/src/compartir.ts` (`encodeCompartible`, `decodeCompartible`), con pruebas en
  `packages/verification/test/compartir.test.ts`.
- PWA: `apps/web/src/features/alertas/` (`compartida.ts`, `CompartirAlerta.tsx`, `VerificarCompartidaPage.tsx`),
  `apps/web/src/components/QrCode.tsx`, ruta `/v`. Pruebas: `CompartirAlerta.test.tsx`, `QrCode.test.tsx`.
- No toca la API ni la base de datos: **no guarda nada** en PostgreSQL ni en Oracle.
