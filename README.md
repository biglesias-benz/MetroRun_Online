# Cyber-Vet (web)
Entrada: index.html; estilos: css/game.css; juego: js/core, js/mundo y js/juego (scripts clásicos; el orden de carga en index.html importa); Three.js r128 local: vendor/three.min.js. Ábrelo con doble clic o npm start.
En Claude Code: abre esta carpeta (`cd Documents\cyber-vet-web` y luego `claude`). El contexto completo está en `CLAUDE.md`.

## Campaña MetroRun

Descomprime el proyecto y abre `index.html` en el navegador. Elige un personaje para iniciar la campaña. El botón **Exploración original** abre la versión anterior.

- **WASD** para moverte y **E** para recoger suministros o tomar el metro.
- **Clic izquierdo** ataca con el arma equipada. **Z** o clic derecho usa el pulso, **X** llama al perro y **G** activa el vínculo cuando esa habilidad está disponible.
- **M** abre el mapa. Busca el marcador verde del **Templo Votivo**, al oeste del metro inicial. Los sobrevivientes esperan dentro de la nave con entrada por el este.
- Empieza en el **metro Plaza de Maipú** con cajas personales de materiales. Si caes en Maipú, reapareces en ese metro con tu mochila. Fabriquen equipo, lleguen al templo, hablen con los sobrevivientes, despejen a los zombis y acompañen al grupo hasta la salida este. Después vuelvan al metro para continuar con las oleadas y el viaje de la campaña.

### Profesiones, mochila y objetivos

- **F3** o **I** abre la mochila por categorías. Selecciona un objeto y presiona **1–4** para asignarlo. Fuera de la mochila, usa el mismo número para equiparlo o consumirlo. **H** sigue usando un botiquín.
- El **Atleta** corre más rápido, gasta menos aguante al esprintar y llega a los alijos altos con un doble salto. Mantén **Espacio** para ganar altura y vuelve a pulsarlo cerca del punto más alto.
- El **Ingeniero** usa los bancos marcados «Taller» con **E**. Fabrica armas, placas y celdas con chatarra y circuitos de las cajas de mantenimiento. Hay un banco cerca del punto de inicio.
- Con **R** recargas las armas que usan cartuchos o celdas. En la armería y el armario del templo hay armas alternativas y una pistola de respaldo con munición ilimitada.
- Algunas estaciones requieren buscar un fusible y reparar el generador. En otras, usa la radio y resiste los refuerzos hasta que se confirme la señal. El objetivo sale bajo el nombre de la estación.

## MetroRun cooperativo · 1 a 5 jugadores

### Jugar solo

Descomprime el ZIP y abre `index.html`. Elige un personaje. En **Ajustes (T)** puedes bajar la resolución a **640 × 360** o **480 × 270**. El juego arranca en **960 × 540** con los efectos completos apagados. Actívalos si tu PC mueve bien el juego y quieres lluvia, humo, haces de luz y resplandor.

### Jugar juntos por la misma red

1. En el PC que levantará el servidor, instala Node.js si hace falta. Abre una terminal dentro de la carpeta del juego y ejecuta `npm ci` y luego `npm start`.
2. En Windows, ejecuta `ipconfig` y busca la **Dirección IPv4** de tu conexión Wi-Fi o Ethernet. Todos, incluido quien crea la sala, abren esa IP con el puerto 3000. Ejemplo: `http://192.168.1.25:3000`. Si Windows pregunta por el acceso al servidor, habilítalo para la red privada.
3. Una persona pulsa **Crear sala**, copia el enlace y se lo comparte al equipo. Los demás abren el enlace, pulsan **Unirse** y eligen personaje. También pueden ingresar el código de 10 caracteres a mano.
4. Acérquense al acceso cuando la estación esté despejada. Quien creó la sala pulsa **E** para que todos viajen juntos. En estaciones con fusible o radio, cualquier integrante puede cumplir el objetivo.

### Jugar desde casas distintas

Si los PC están en redes diferentes, se necesita una dirección del servidor accesible para todos. Una opción es conectar los PC a una red privada virtual compartida y usar la IP que esa red le asigna al PC que ejecuta `npm start`. Otra opción es subir esta carpeta a un alojamiento que ejecute Node.js y permita conexiones WebSocket, iniciar con `npm start` y compartir el enlace HTTPS del alojamiento. Un sitio estático sirve para abrir la campaña individual. Las salas requieren el servidor de MetroRun.

Mantén abierta la pestaña de quien crea la sala. Ese navegador simula los zombis y controla el progreso de la estación. Si cierra la pestaña, se termina la sala. Las partidas son temporales y están pensadas para jugar con amigos. Cada integrante puede revisar sus propias cajas. El equipo comparte los zombis, los objetivos y el viaje.

### Armas, exploración y equipo

- **E** revisa cajas, usa bancos y completa objetivos. Busca suministros en el búnker de Maipú, los accesos del metro, los bordes del mapa, las bodegas y los techos.
- **I** abre la mochila. Equipa el sable para atacar cerca sin gastar munición. Las armas con cargador usan **R** para cargar celdas o cartuchos desde la reserva. La pistola de respaldo conserva munición ilimitada.
- **Médico**. Fabrica botiquines con insumos médicos desde la mochila. Los botiquines le curan más vida al usarlos.
- **Ingeniero**. Usa el taller del metro para fabricar pistolas, sables, munición y protecciones. Entrega las armas de a una y la munición en la cantidad elegida.
- **Atleta**. Fabrica un **shot de salto** por cada dos concentrados. Puede llevar hasta tres y entregarlos a cualquier aliado. Cada shot da 45 segundos de salto alto. Conserva sus alijos y su gel exclusivo.
- **Secretaria**. Su mochila admite más suministros y puede equipar la pistola silenciada que fabrica el Ingeniero.
- **Cantante**. Mejora cartuchos o celdas con compuesto de carga. La munición resultante aumenta un 35 % el daño del disparo y se prioriza en la recarga. Conserva su bonificación de daño con armas.
- **Luchadora**. Conserva su protección natural y su bonificación de daño.
- Para compartir, ponte a cuatro metros o menos de un aliado, selecciona el objeto en la mochila, elige el nick y la cantidad, y pulsa **Entregar**. Los compañeros no reciben daño de tus disparos ni del sable.

## Nombres, ajustes y comunicación

- En la sala escribe un nick antes de elegir personaje. Los aliados muestran el nick y la profesión sobre su modelo con el mismo traje que ves al controlar ese personaje.
- Abre **Esc** o **T** para ver Audio, Gráficos, Sensibilidad y mira, y Movimiento. En línea, la partida sigue activa al abrir este menú.
- Pulsa **Enter** para abrir el chat de equipo, escribe y pulsa **Enter** para enviar. Usa **Esc** para cerrarlo.
- En **Ajustes → Audio** activa **Automático por voz** o **Mantener B para hablar** y permite el micrófono en el navegador. La captura parte apagada. Puedes ajustar por separado el volumen de los efectos y de los compañeros. El audio viaja por el mismo servidor de sala y el juego no lo graba.
- Para probar la voz en tu PC usa `http://127.0.0.1:3000`. Desde otros equipos abre el enlace **HTTPS** del juego para que el navegador permita el micrófono.

## Publicar un enlace único para jugar desde casas distintas

1. Crea un repositorio en GitHub y sube el **contenido** de la carpeta extraída MetroRun. En la raíz deben verse `package.json`, `package-lock.json`, `server.js` e `index.html`. Sube también las carpetas `css`, `img`, `js` y `vendor`. Deja fuera `node_modules`.
2. En [Render](https://dashboard.render.com/), elige **New → Web Service** y conecta el repositorio.
3. Elige **Node** y configura **Build Command** como `npm ci --omit=dev` y **Start Command** como `npm start`. Si dejaste todo dentro de una subcarpeta, indícala en **Root Directory**. El servidor usa automáticamente el puerto que le entrega Render.
4. Cuando termine el despliegue, abre la dirección HTTPS que te entrega Render, por ejemplo `https://tu-metrorun.onrender.com`. Desde ahí pulsa **Crear sala** y copia el enlace que ya incluye el código. Tus amigos abren ese enlace en su navegador, pulsan **Unirse**, escriben su nick y eligen profesión.
5. Puedes cerrar la terminal de tu PC para el juego publicado. Mantén abierta tu pestaña de anfitrión, que sigue simulando la partida. En el plan gratuito el servicio puede tardar alrededor de un minuto en arrancar tras estar inactivo.

Tus amigos solo necesitan navegador y acceso al enlace. En Render las conexiones de la sala viajan por WSS, y la voz por el mismo canal. El juego individual también se puede abrir con `index.html`.

Documentación: [Alojar Express en Render](https://render.com/docs/deploy-node-express-app), [WebSockets](https://render.com/docs/websocket) y [plan gratuito](https://render.com/docs/free).
