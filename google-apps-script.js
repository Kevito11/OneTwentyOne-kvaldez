/**
 * =========================================================================================================
 * GOOGLE APPS SCRIPT — MINISTERIO DE JÓVENES ICC (ONETWENTYONE)
 * =========================================================================================================
 * Hoja activa: "Campamento" (Pre-Registro Campamento de Jóvenes ICC 2027)
 *
 * Columnas:
 * A: Fecha | B: Hora | C: Código de Boleto | D: Nombre | E: Apellido
 * F: Correo | G: Teléfono | H: Iglesia | I: Rango de Edad | J: Nombre del Evento
 * =========================================================================================================
 */

var ADMIN_TEST_EMAIL = "kevito.valdez@gmail.com";

/**
 * 1. MENÚ DE ADMINISTRACIÓN EN GOOGLE SHEETS
 */
function onOpen() {
  var ui = SpreadsheetApp.getUi();
  ui.createMenu('OneTwentyOne - Admin')
    .addItem('📊 Consultar correos restantes hoy', 'consultarCorreosRestantes')
    .addItem('✉️ Probar permisos de correo', 'probarPermisos')
    .addToUi();
}

/**
 * 2. RECIBIR PETICIONES POST (Pre-Registro Campamento de Jóvenes ICC 2027)
 */
function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var activeSpreadsheet = SpreadsheetApp.getActiveSpreadsheet();

    var sheet = activeSpreadsheet.getSheetByName("Campamento");
    if (!sheet) {
      sheet = activeSpreadsheet.insertSheet("Campamento");
      sheet.appendRow([
        "Fecha", "Hora", "Código de Boleto", "Nombre", "Apellido",
        "Correo", "Teléfono", "Iglesia", "Rango de Edad", "Nombre del Evento"
      ]);
    }

    var now = new Date();
    var timezone = Session.getScriptTimeZone();
    var dateFormatted = Utilities.formatDate(now, timezone, "dd/MM/yyyy");
    var timeFormatted = Utilities.formatDate(now, timezone, "hh:mm:ss a");

    var rowData = [
      dateFormatted,
      timeFormatted,
      data.ticketCode || "",
      data.firstName || "",
      data.lastName || "",
      data.email || "",
      data.phone || "",
      data.church || "Iglesia De Convertidos a Cristo",
      data.ageGroup || "",
      data.event || "Campamento de Jóvenes ICC 2027"
    ];

    sheet.appendRow(rowData);
    SpreadsheetApp.flush();

    try {
      enviarCorreoConfirmacion(data);
    } catch (emailError) {
      console.error("Error al enviar correo de confirmación: " + emailError.toString());
    }

    return jsonResponse_({ status: 'success' });
  } catch (error) {
    return jsonResponse_({ status: 'error', message: error.toString() });
  }
}

/**
 * 3. RECIBIR CONSULTAS GET (Verificación de boleto/pre-registro por código)
 */
function doGet(e) {
  try {
    var codeToFind = e.parameter.code;
    if (!codeToFind) {
      return jsonResponse_({ status: 'error', message: 'Falta el código de boleto.' });
    }

    var searchUpper = String(codeToFind).trim().toUpperCase();
    var sheets = SpreadsheetApp.getActiveSpreadsheet().getSheets();

    for (var s = 0; s < sheets.length; s++) {
      var sheet = sheets[s];
      var sheetName = sheet.getName();
      if (sheetName === "Pre-ordenes Menú") continue;

      var data = sheet.getDataRange().getValues();
      for (var i = 1; i < data.length; i++) {
        var rowCode = String(data[i][2] || "").trim().toUpperCase();
        if (rowCode === searchUpper) {
          var isNoMerchSheet = sheetName === "Campamento" || sheetName === "Media Vigilia";
          return jsonResponse_({
            status: 'success',
            date: data[i][0],
            time: data[i][1],
            ticketCode: data[i][2],
            firstName: data[i][3],
            lastName: data[i][4],
            email: data[i][5],
            phone: data[i][6],
            church: data[i][7],
            ageGroup: data[i][8],
            interestedInMerch: isNoMerchSheet ? 'No' : data[i][9],
            merchItems: isNoMerchSheet ? 'Ninguno' : data[i][10],
            merchTotal: isNoMerchSheet ? 0 : data[i][11],
            event: isNoMerchSheet
              ? (data[i][9] || (sheetName === 'Campamento' ? 'Campamento de Jóvenes 2027' : 'Media Vigilia RESET'))
              : (data[i][12] || 'Conferencia Sin Filtros')
          });
        }
      }
    }

    return jsonResponse_({ status: 'not_found', message: 'Boleto no encontrado.' });
  } catch (error) {
    return jsonResponse_({ status: 'error', message: error.toString() });
  }
}

/**
 * 4. CORREO DE CONFIRMACIÓN DE PRE-REGISTRO (Campamento de Jóvenes ICC 2027)
 */
function enviarCorreoConfirmacion(data) {
  var email = data.email;
  if (!email) return;

  var ticketUrl = data.ticketUrl || ("https://ministeriodejovenesicc.netlify.app/ticket/" + data.ticketCode);
  var qrCodeUrl = "https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=" + encodeURIComponent(ticketUrl);

  var subject = "🏕️ ¡Pre-Registro Recibido! - Campamento de Jóvenes ICC 2027";
  var fullName = ((data.firstName || "") + " " + (data.lastName || "")).trim();

  var htmlBody = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
    </head>
    <body style="background-color: #030712; color: #ffffff; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
      <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #030712; padding: 36px 16px;">
        <tr>
          <td align="center">
            <table width="100%" max-width="520" border="0" cellspacing="0" cellpadding="0" style="max-width: 520px; background-color: #0a1410; border: 1px solid #14532d; border-radius: 16px; padding: 28px; text-align: left;">
              <tr>
                <td style="padding-bottom: 20px; border-bottom: 1px solid #14532d;">
                  <div style="color: #34d399; font-size: 11px; text-transform: uppercase; letter-spacing: 2px; font-weight: 700; margin-bottom: 4px;">Pre-Registro Confirmado</div>
                  <div style="font-size: 24px; font-weight: 900; color: #ffffff; letter-spacing: -0.5px;">CAMPAMENTO JÓVENES ICC 2027</div>
                </td>
              </tr>
              <tr>
                <td style="font-size: 15px; color: #e2e8f0; line-height: 1.6; padding: 22px 0;">
                  ¡Hola <strong>${data.firstName || "Joven"}</strong>! 👋 ¡Que Dios te bendiga mucho!<br><br>
                  Hemos recibido con éxito tu solicitud de pre-registro para el <strong>Campamento de Jóvenes ICC 2027</strong>. 🎉<br><br>
                  Más adelante te notificaremos por correo electrónico y a través de nuestras redes sociales con los montos oficiales y las instrucciones de pago para completar tu inscripción formal. ¡Prepárate para vivir 3 días inolvidables buscando al Señor! 🏕️🙌
                </td>
              </tr>
              <tr>
                <td>
                  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #0f1f19; border: 1px solid #166534; border-radius: 12px; padding: 18px;">
                    <tr><td style="font-size: 11px; color: #86efac; text-transform: uppercase; letter-spacing: 1px;">Participante</td></tr>
                    <tr><td style="font-size: 16px; font-weight: bold; color: #ffffff; padding-bottom: 12px;">${fullName}</td></tr>
                    <tr><td style="font-size: 11px; color: #86efac; text-transform: uppercase; letter-spacing: 1px;">Código de Pre-Reserva</td></tr>
                    <tr><td style="font-size: 18px; font-weight: 800; color: #34d399; font-family: monospace; letter-spacing: 1px; padding-bottom: 12px;">${data.ticketCode}</td></tr>
                    <tr><td style="font-size: 11px; color: #86efac; text-transform: uppercase; letter-spacing: 1px;">Fecha</td></tr>
                    <tr><td style="font-size: 14px; color: #ffffff; padding-bottom: 12px;">16 al 18 de Abril, 2027 · Salida 02:00 PM</td></tr>
                    <tr><td style="font-size: 11px; color: #86efac; text-transform: uppercase; letter-spacing: 1px;">Iglesia</td></tr>
                    <tr><td style="font-size: 14px; color: #ffffff;">${data.church || "Iglesia De Convertidos a Cristo"}</td></tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td align="center" style="padding: 24px 0 16px 0;">
                  <div style="background-color: #ffffff; padding: 12px; border-radius: 12px; display: inline-block;">
                    <img src="${qrCodeUrl}" alt="Código QR" width="140" height="140" style="display: block;" />
                  </div>
                  <div style="font-size: 12px; color: #94a3b8; margin-top: 8px;">Código QR de referencia para tu pre-registro</div>
                </td>
              </tr>
              <tr>
                <td align="center" style="padding-bottom: 16px;">
                  <a href="${ticketUrl}" target="_blank" style="background-color: #059669; color: #ffffff; display: inline-block; padding: 12px 24px; font-weight: 800; border-radius: 50px; text-decoration: none; font-size: 14px;">
                    Ver mi Pre-Registro en Línea
                  </a>
                </td>
              </tr>
              <tr>
                <td style="padding-top: 18px; font-size: 12px; color: #86efac; line-height: 1.5; border-top: 1px solid #14532d;">
                  Si tienes alguna duda, escríbenos por Instagram a <a href="https://www.instagram.com/onetwentyoneicc" target="_blank" style="color: #ffffff; text-decoration: underline;">@onetwentyoneicc</a> o <a href="https://www.instagram.com/jovenes_icc" target="_blank" style="color: #ffffff; text-decoration: underline;">@jovenes_icc</a>.
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;

  MailApp.sendEmail({
    to: email,
    subject: subject,
    htmlBody: htmlBody,
    name: "Campamento de Jóvenes ICC"
  });
}

/**
 * 5. UTILIDADES ADMINISTRATIVAS
 */
function probarPermisos() {
  MailApp.sendEmail(ADMIN_TEST_EMAIL, "Prueba de Permisos - Jóvenes ICC", "Si lees esto, los permisos de envío de correo están 100% activos para la cuenta.");
  SpreadsheetApp.getUi().alert("Prueba de permisos de correo enviada a " + ADMIN_TEST_EMAIL);
}

function consultarCorreosRestantes() {
  var cuota = MailApp.getRemainingDailyQuota();
  SpreadsheetApp.getUi().alert(
    "Cuota de Correos Disponibles Hoy",
    "📊 Tienes " + cuota + " correos disponibles para enviar hoy.\n\n" +
    "• Cuentas personales (@gmail.com): 100 correos cada 24 horas.\n" +
    "• Cuentas Google Workspace: 1,500 correos cada 24 horas.",
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}

function jsonResponse_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
