# BFT U-Link

Controle sus cancelas y automatismos BFT equipados con U-Link (tarjeta B-EBA U-Link, aplicación BFT U-Control) desde Gladys: abrir, cerrar, parar, estado y porcentaje de apertura, en sus paneles y en sus escenas.

## Antes de empezar

- La cancela ya debe funcionar en la **aplicación móvil de BFT** (U-Control / U-Link): instalada allí y respondiendo a las órdenes.
- Anote el **correo electrónico** y la **contraseña** de esa cuenta BFT.
- La integración pasa por la **nube de BFT**: BFT no ofrece acceso local a sus automatismos. Gladys y la cancela necesitan Internet.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **BFT U-Link** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

En la pestaña **Configuración** de la integración:

| Campo                      | Función                                                                                       |
| -------------------------- | --------------------------------------------------------------------------------------------- |
| Correo electrónico         | El correo de su cuenta BFT.                                                                   |
| Contraseña                 | La contraseña de esa cuenta (guardada en Gladys, nunca mostrada ni escrita en los registros). |
| Intervalo de actualización | Frecuencia de lectura de una cancela en reposo, en segundos (30 por defecto, 10 como mínimo). |

Guarde y haga clic en **Probar la conexión**: el botón muestra cuántas cancelas tiene la cuenta. En caso de error, el estado de la conexión indica la causa (contraseña rechazada, nube de BFT inaccesible).

## Añadir las cancelas

Abra la pestaña **Descubrimiento**: allí aparece cada automatismo de la cuenta BFT. Haga clic en **Añadir**. Cada cancela se convierte en un dispositivo de tipo «persiana» con:

- **Cancela**: los botones abrir, parar y cerrar, y el estado conocido (abierta, cerrada, detenida);
- **Apertura**: el porcentaje de apertura leído en el motor (0 % cerrada, 100 % abierta). En una cancela batiente, es la hoja más abierta.

Una cancela en reposo se lee al intervalo elegido; tras una orden o durante un movimiento, se lee cada 10 segundos para seguir el recorrido hasta el final. Si la cancela pierde su conexión con la nube de BFT (corte de luz o de Internet), su insignia pasa a «inaccesible».

## Escenas y paneles

**Disparadores de escena**

- **Estado de la cancela cambiado**: la cancela se abrió, se cerró, empezó a moverse o se detuvo a medio camino. Filtros: la cancela, el nuevo estado. Variables: `state` (nuevo estado: `open`, `closed`, `moving`, `stopped`), `previous_state` y `position` (apertura en %).
- **Conexión de la cancela cambiada**: la cancela perdió su conexión con la nube de BFT o la recuperó. Filtros: la cancela, `offline` u `online`. Variable: `connection`.

**Acciones de escena**

- **Controlar una cancela BFT**: abrir, cerrar o parar una cancela. Resultados: `command` (la orden enviada) y `sent` (aceptada por la nube).
- **Leer una cancela BFT**: lee ahora el estado de la cancela. Resultados: `state`, `position` y `online`, para una condición de la escena (por ejemplo «si la cancela sigue abierta a las 23 h, cerrarla y enviarme un mensaje»).

Las órdenes habituales de las persianas de Gladys (abrir, cerrar, parar) también funcionan en las escenas.

**Widget de panel «Cancela BFT»**

Muestra el nombre de la cancela, su apertura en directo, su estado, su conexión con la nube y los botones **Abrir** (con confirmación), **Cerrar** y **Parar**. Elija una cancela en los ajustes del widget; si se deja vacío con varias cancelas, muestra una línea de estado por cancela.

## Límites

- Sin posición objetivo: los automatismos BFT solo aceptan abrir, cerrar y parar.
- Todo pasa por la nube de BFT: si falla, las órdenes fallan hasta que vuelva (el estado de la conexión lo indica en la pestaña Configuración).

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-bft-u-link/issues).
