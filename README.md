# GREYX NAILS

Agenda web para manicurista. Construida con HTML, CSS y JavaScript, usando Firebase Authentication y Cloud Firestore. No requiere Node.js ni un servidor propio.

## Antes de comenzar

Necesitas una cuenta de Google/Firebase y una cuenta de GitHub. La publicación con GitHub Pages es gratuita para repositorios públicos.

## 1. Crear Firebase desde cero

1. Entra a https://console.firebase.google.com/
2. Crea un proyecto llamado `greyx-nails`.
3. En Authentication > Sign-in method, activa **Email/Password**.
4. En Authentication > Users, agrega manualmente el correo y contraseña de la manicurista. La aplicación no tiene registro público.
5. En Firestore Database, crea una base de datos en modo producción.
6. En reglas de Firestore, pega el contenido de `firestore.rules` y publica.
7. En Configuración del proyecto > General > Tus apps, agrega una aplicación web (`</>`). Copia la configuración que Firebase muestra.
8. Abre `firebase.js` y reemplaza cada valor `PEGA_AQUI...` por el valor real de tu configuración. No pongas aquí la contraseña de Firebase ni claves privadas de cuentas de servicio.

## 2. Publicar en GitHub Pages

1. Crea un repositorio llamado `greyx-nails`.
2. Sube los seis archivos del proyecto conservando sus nombres y estructura.
3. En el repositorio abre Settings > Pages.
4. En Build and deployment selecciona **Deploy from a branch**.
5. Selecciona la rama `main` y la carpeta `/ (root)`, guarda.
6. Espera a que GitHub Pages publique el sitio. La dirección será similar a `https://TU-USUARIO.github.io/greyx-nails/`.

## 3. Autorizar el dominio en Firebase

En Firebase Authentication > Settings > Authorized domains agrega el dominio `TU-USUARIO.github.io` (sin `https://` ni rutas).

## 4. Uso

- Inicia sesión con el usuario que creaste en Firebase.
- En Configuración define horario de apertura, cierre, días laborables y moneda.
- En Servicios ajusta nombres, precios y duración.
- En Agenda crea las citas.
- Las clientas aparecen automáticamente en el directorio al guardar una cita.

## Cómo funciona el control de horarios

La app reserva intervalos en Firestore al guardar una cita. Si otra reserva intenta ocupar el mismo intervalo, se rechaza. Las citas canceladas liberan el horario. La duración debe ser múltiplo de 15 minutos y las horas deben ajustarse al intervalo configurado.

## Importante

- La zona horaria de fechas se interpreta en la zona local del dispositivo. Para uso en República Dominicana, configura los dispositivos con la zona horaria correcta (America/Santo_Domingo).
- Los ingresos del panel cuentan los anticipos recibidos y, para citas completadas, el saldo restante. Las citas canceladas no se incluyen.
- Firestore puede generar cargos si se supera la cuota gratuita; revisa el panel de uso y facturación de Firebase.
- La configuración de Firestore mostrada es por usuario autenticado. No compartas las credenciales. Si en el futuro varias manicuristas deben tener roles distintos, habrá que ampliar las reglas.
- GitHub Pages sirve archivos públicos: la configuración web de Firebase es visible en el navegador por diseño. La protección real depende de Authentication y las reglas de Firestore, no de ocultar la API key.
