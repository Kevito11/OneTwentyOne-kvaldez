/**
 * =========================================================================================================
 * GUÍA OFICIAL DE COLUMNAS — HOJA DE REGISTROS (COMPARTIR DE JÓVENES ICC 2026 / CONFERENCIA)
 * =========================================================================================================
 * 
 * | Col | Letra | Encabezado                | Tipo de Dato            | Valores Esperados / Formato                         | Ejemplo                              | Uso / Quién lo llena          |
 * |:---:|:-----:|:--------------------------|:------------------------|:----------------------------------------------------|:-------------------------------------|:------------------------------|
 * | 1   |   A   | Fecha                     | Texto / Fecha           | dd/MM/yyyy                                          | 27/11/2026                           | Sistema (Formulario web)      |
 * | 2   |   B   | Hora                      | Texto / Hora            | hh:mm:ss a                                          | 07:15:30 PM                          | Sistema (Formulario web)      |
 * | 3   |   C   | Código de Boleto          | Texto alfanumérico      | 121-CENA-XXXX / 121-COMP-XXXX                       | 121-CENA-4892                        | Sistema (Código único)        |
 * | 4   |   D   | Nombre                    | Texto                   | Nombre(s) del participante                          | Juan Carlos                          | Usuario en el registro        |
 * | 5   |   E   | Apellido                  | Texto                   | Apellido(s) del participante                        | Pérez Rodríguez                      | Usuario en el registro        |
 * | 6   |   F   | Correo                    | Texto / Email           | Correo electrónico válido (@)                       | participante@gmail.com               | Usuario (Para notificaciones) |
 * | 7   |   G   | Teléfono                  | Texto / Teléfono        | Teléfono o WhatsApp de contacto                     | (809) 555-0123                       | Usuario (Contacto / Soporte)  |
 * | 8   |   H   | Iglesia                   | Texto                   | Nombre de iglesia o 'Invitado'                      | Iglesia De Convertidos a Cristo      | Usuario en el registro        |
 * | 9   |   I   | Rango de Edad             | Texto                   | 'Menor de 18', '18 a 25', '26 a 35', 'Más de 35'    | 18 a 25                              | Usuario en el registro        |
 * | 10  |   J   | Nombre del Evento         | Texto                   | Nombre de la actividad registrada                   | Compartir de Jóvenes ICC 2026        | Sistema                       |
 * | 11  |   K   | Estado de Notificación    | Texto de Sistema        | Historial de correos enviados                       | Info 1-Clic Enviada (27/11/2026)     | Sistema (Envíos de apertura)  |
 * | 12  |   L   | Pagó / Pago Validado      | Texto Administrativo    | 'Sí', 'Validado', 'Confirmado', 'No' o vacío        | Sí                                   | ADMINISTRADORES (Auditoría)   |
 * | 13  |   M   | Estado Pago / Reporte     | Texto de Sistema        | PAGO REPORTADO POR USUARIO (Pendiente validar) [...] | PAGO REPORTADO... [27/11/2026 09:30] | Usuario en /reportar-pago     |
 * | 14  |   N   | Recordatorio Pago Enviado | Texto de Sistema        | 'Enviado (dd/MM/yyyy hh:mm a)' o vacío              | Enviado (27/11/2026 10:15 AM)        | Sistema (Recordatorio masivo) |
 * | 15  |   O   | Aviso Compartir Enviado   | Texto de Sistema        | 'Enviado (dd/MM/yyyy hh:mm a)' o vacío              | Enviado (01/12/2026 08:00 AM)        | Sistema (Aviso Compartir)     |
 * 
 * NOTA: La columna L ("Pagó / Pago Validado") es la columna que los administradores marcan manualmente con "Sí".
 * Al tener "Sí", el sistema excluye automáticamente a esa persona de los correos de recordatorio masivo de cobro.
 * =========================================================================================================
 * 
 * 1. RECIBIR DATOS POST (Registra al usuario respetando tu orden de columnas)
 */
function doPost(e) {
  try {
    var jsonString = e.postData.contents;
    var data = JSON.parse(jsonString);

    var activeSpreadsheet = SpreadsheetApp.getActiveSpreadsheet();

    // Si la acción es registrar/actualizar pre-orden de comida
    if (data.action === 'preorderFood') {
      var codeToFind = data.ticketCode;
      if (!codeToFind) {
        return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: 'Falta el código de boleto.' }))
          .setMimeType(ContentService.MimeType.JSON);
      }

      var confSheet = activeSpreadsheet.getSheetByName("Conferencia") || activeSpreadsheet.getActiveSheet();
      var confValues = confSheet.getDataRange().getValues();
      var foundUser = null;

      for (var i = 1; i < confValues.length; i++) {
        if (String(confValues[i][2]).trim() === String(codeToFind).trim()) {
          foundUser = {
            firstName: confValues[i][3],
            lastName: confValues[i][4],
            email: confValues[i][5],
            phone: confValues[i][6]
          };
          break;
        }
      }

      if (!foundUser) {
        return ContentService.createTextOutput(JSON.stringify({ status: 'not_found', message: 'Código de boleto no encontrado en los registros de la Conferencia.' }))
          .setMimeType(ContentService.MimeType.JSON);
      }

      var foodSheet = activeSpreadsheet.getSheetByName("Pre-ordenes Menú");
      if (!foodSheet) {
        foodSheet = activeSpreadsheet.insertSheet("Pre-ordenes Menú");
        var headers = [
          "Fecha", "Hora", "Código de Boleto", "Nombre", "Apellido", "Correo", "Teléfono",
          "Negocio", "Detalle del Pedido", "Total (RD$)"
        ];
        foodSheet.appendRow(headers);
      }

      var now = new Date();
      var timezone = Session.getScriptTimeZone();
      var dateFormatted = Utilities.formatDate(now, timezone, "dd/MM/yyyy");
      var timeFormatted = Utilities.formatDate(now, timezone, "hh:mm:ss a");

      // Extract per-vendor data from vendorBreakdowns
      var vendorBreakdowns = data.vendorBreakdowns || [];

      // Fallback: if no breakdown, create one entry with combined data
      if (vendorBreakdowns.length === 0 && data.preorderDetails) {
        vendorBreakdowns = [{ vendorName: "General", details: data.preorderDetails, subtotal: data.totalEstimated || 0 }];
      }

      // For each vendor, write or update ONE row in the sheet (keyed by ticket + vendorName)
      var existingValues = foodSheet.getDataRange().getValues();

      for (var vb = 0; vb < vendorBreakdowns.length; vb++) {
        var vbEntry = vendorBreakdowns[vb];
        var foundRowIndex = -1;

        // Look for an existing row for this ticket + vendor
        for (var j = 1; j < existingValues.length; j++) {
          var rowTicket = String(existingValues[j][2]).trim();
          var rowVendor = String(existingValues[j][7]).trim();
          if (rowTicket === String(codeToFind).trim() && rowVendor === vbEntry.vendorName) {
            foundRowIndex = j + 1;
            break;
          }
        }

        var rowData = [
          dateFormatted,
          timeFormatted,
          codeToFind,
          foundUser.firstName,
          foundUser.lastName,
          foundUser.email,
          foundUser.phone,
          vbEntry.vendorName,
          vbEntry.details || "Ninguno",
          vbEntry.subtotal || 0
        ];

        if (foundRowIndex !== -1) {
          foodSheet.getRange(foundRowIndex, 1, 1, rowData.length).setValues([rowData]);
        } else {
          foodSheet.appendRow(rowData);
          // Update existingValues cache to avoid duplicate appends in same run
          existingValues.push(rowData);
        }
      }

      // Send ONE confirmation email with full breakdown grouped by vendor
      try {
        enviarCorreoPreordenComida({
          email: foundUser.email,
          firstName: foundUser.firstName,
          lastName: foundUser.lastName,
          ticketCode: codeToFind,
          preorderDetails: data.preorderDetails,
          vendorBreakdowns: vendorBreakdowns,
          totalEstimated: data.totalEstimated,
          activeTheme: data.activeTheme
        });
      } catch (emailError) {
        console.error("Error al enviar correo de confirmación de menú: " + emailError.toString());
      }

      return ContentService.createTextOutput(JSON.stringify({
        status: 'success',
        message: 'Tu orden ha sido registrada correctamente.'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // Si la acción es actualizar mercancía para un boleto existente
    if (data.action === 'updateMerch') {
      var codeToFind = data.ticketCode;
      if (!codeToFind) {
        return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: 'Falta el código de boleto.' }))
          .setMimeType(ContentService.MimeType.JSON);
      }

      var sheet = activeSpreadsheet.getSheetByName("Conferencia") || activeSpreadsheet.getActiveSheet();
      var values = sheet.getDataRange().getValues();
      var foundRowIndex = -1;

      for (var i = 1; i < values.length; i++) {
        if (String(values[i][2]).trim() === String(codeToFind).trim()) {
          foundRowIndex = i + 1; // 1-indexed row en Google Sheets
          break;
        }
      }

      if (foundRowIndex === -1) {
        return ContentService.createTextOutput(JSON.stringify({ status: 'not_found', message: 'Código de boleto no encontrado en los registros.' }))
          .setMimeType(ContentService.MimeType.JSON);
      }

      // Actualizar columnas J (10: Interés), K (11: Items), L (12: Total)
      sheet.getRange(foundRowIndex, 10).setValue('Sí');
      sheet.getRange(foundRowIndex, 11).setValue(data.merchItems || 'Ninguno');
      sheet.getRange(foundRowIndex, 12).setValue(data.merchTotal || 0);

      // Construir objeto con datos de la fila + nueva mercancía
      var rowData = values[foundRowIndex - 1];
      var updatedData = {
        firstName: rowData[3],
        lastName: rowData[4],
        email: rowData[5],
        phone: rowData[6],
        church: rowData[7],
        ageGroup: rowData[8],
        ticketCode: codeToFind,
        interestedInMerch: 'Sí',
        merchItems: data.merchItems || 'Ninguno',
        merchTotal: data.merchTotal || 0,
        merchImageUrls: data.merchImageUrls || '',
        event: rowData[12] || 'Conferencia Sin Filtros',
        eventType: (rowData[12] && rowData[12].indexOf('RESET') !== -1) ? 'vigilia' : 'conferencia',
        ticketUrl: data.ticketUrl || ("https://ministeriodejovenesicc.netlify.app/ticket/" + codeToFind),
        activeTheme: data.activeTheme // Sincronizado
      };

      try {
        enviarCorreoConfirmacion(updatedData);
      } catch (emailError) {
        console.error("Error al enviar correo de actualización: " + emailError.toString());
      }

      return ContentService.createTextOutput(JSON.stringify({
        status: 'success',
        message: 'Mercancía actualizada correctamente.',
        updatedData: updatedData
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // Si la acción es confirmar asistencia (pre-evento)
    if (data.action === 'confirmAttendance') {
      var ticketCode = data.ticketCode;
      var attending = data.attending; // "Si" o "No"
      
      var sheet = activeSpreadsheet.getSheetByName("Conferencia") || activeSpreadsheet.getActiveSheet();
      
      var values = sheet.getDataRange().getValues();
      var foundRowIndex = -1;
      
      for (var i = 1; i < values.length; i++) {
        if (String(values[i][2]).trim() === String(ticketCode).trim()) {
          foundRowIndex = i + 1;
          break;
        }
      }
      
      if (foundRowIndex !== -1) {
        // Escribir "Si" o "No" en la columna P (Columna 16)
        sheet.getRange(foundRowIndex, 16).setValue(attending);
        SpreadsheetApp.flush();
        return ContentService.createTextOutput(JSON.stringify({ status: "success", message: "Asistencia guardada" }))
                             .setMimeType(ContentService.MimeType.JSON);
      } else {
        return ContentService.createTextOutput(JSON.stringify({ status: "error", message: "Boleto no encontrado" }))
                             .setMimeType(ContentService.MimeType.JSON);
      }
    }

    // Si la acción es reportar pago por parte del usuario (Vista Kiosco /reportar-pago simplificada)
    if (data.action === 'REPORT_PAYMENT' || data.action === 'reportPayment') {
      var codeToFind = data.code || data.ticketCode;
      if (!codeToFind) {
        return ContentService.createTextOutput(JSON.stringify({ 
          status: 'error', 
          message: 'Falta el código de boleto o referencia.' 
        })).setMimeType(ContentService.MimeType.JSON);
      }

      var sheets = activeSpreadsheet.getSheets();
      var foundSheet = null;
      var foundRowIndex = -1;
      var foundUser = null;
      var searchCode = String(codeToFind).trim().toUpperCase();

      for (var s = 0; s < sheets.length; s++) {
        var sName = sheets[s].getName();
        if (sName === "Pre-ordenes Menú") continue;

        var sheetObj = sheets[s];
        var sValues = sheetObj.getDataRange().getValues();

        for (var i = 1; i < sValues.length; i++) {
          var rowCode = String(sValues[i][2]).trim().toUpperCase(); // Columna C (Código de Boleto)
          var rowEmail = String(sValues[i][5] || "").trim().toLowerCase(); // Columna F (Correo)
          
          if (rowCode === searchCode || (searchCode.indexOf('@') !== -1 && rowEmail === searchCode.toLowerCase())) {
            foundSheet = sheetObj;
            foundRowIndex = i + 1; // 1-indexed
            foundUser = {
              firstName: sValues[i][3],
              lastName: sValues[i][4],
              email: sValues[i][5],
              phone: sValues[i][6]
            };
            break;
          }
        }
        if (foundSheet) break;
      }

      if (!foundSheet || foundRowIndex === -1) {
        return ContentService.createTextOutput(JSON.stringify({ 
          status: 'not_found', 
          message: 'No encontramos ningún registro con el código ' + codeToFind + '.' 
        })).setMimeType(ContentService.MimeType.JSON);
      }

      // Asegurar columnas de seguimiento en la hoja del participante
      var cols = asegurarColumnasSeguimientoPago(foundSheet);

      // Protección de pagos ya validados:
      // 1. Revisar si la columna dedicada "Pagó / Pago Validado" ya contiene Sí / Validado / Pagado
      var valorPagoValidado = cols.colPagoValidado > 0 ? String(foundSheet.getRange(foundRowIndex, cols.colPagoValidado).getValue() || "").trim().toUpperCase() : "";
      var esValidadoEnColumna = valorPagoValidado === "SI" || 
                               valorPagoValidado === "SÍ" || 
                               valorPagoValidado.indexOf("PAGADO") !== -1 || 
                               valorPagoValidado.indexOf("VALIDADO") !== -1 || 
                               valorPagoValidado.indexOf("CONFIRMADO") !== -1;

      // 2. Revisar si la columna "Estado Pago / Reporte" ya está marcada como pagada
      var estadoActual = foundSheet.getRange(foundRowIndex, cols.colEstadoPago).getValue();
      var estadoActualUpper = String(estadoActual || "").toUpperCase();
      var yaValidadoEnReporte = estadoActualUpper.indexOf("PAGADO") !== -1 ||
                                estadoActualUpper.indexOf("VALIDADO") !== -1 ||
                                estadoActualUpper.indexOf("CONFIRMADO") !== -1 ||
                                estadoActualUpper.indexOf("COMPLETO") !== -1;

      if (esValidadoEnColumna || yaValidadoEnReporte) {
        return ContentService.createTextOutput(JSON.stringify({ 
          status: 'success', 
          message: 'Tu pago ya se encuentra validado y confirmado.',
          ticketCode: codeToFind,
          participant: foundUser ? (foundUser.firstName + " " + foundUser.lastName).trim() : "",
          alreadyValidated: true
        })).setMimeType(ContentService.MimeType.JSON);
      }

      var now = new Date();
      var timezone = Session.getScriptTimeZone();
      var timestampStr = Utilities.formatDate(now, timezone, "dd/MM/yyyy hh:mm a");

      // Escribir únicamente el estado simplificado con fecha y hora
      var detalle = "PAGO REPORTADO POR USUARIO (Pendiente validar) [" + timestampStr + "]";
      foundSheet.getRange(foundRowIndex, cols.colEstadoPago).setValue(detalle);
      SpreadsheetApp.flush();

      return ContentService.createTextOutput(JSON.stringify({ 
        status: 'success', 
        message: 'Tu reporte de pago ha sido registrado correctamente.',
        ticketCode: codeToFind,
        participant: foundUser ? (foundUser.firstName + " " + foundUser.lastName).trim() : ""
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // Si la acción es check-in de llegada en puerta (día del evento)
    if (data.action === 'checkin') {
      var ticketCode = data.ticketCode;
      
      var sheet = activeSpreadsheet.getSheetByName("Conferencia") || activeSpreadsheet.getActiveSheet();
      
      var values = sheet.getDataRange().getValues();
      var foundRowIndex = -1;
      
      for (var i = 1; i < values.length; i++) {
        if (String(values[i][2]).trim() === String(ticketCode).trim()) {
          foundRowIndex = i + 1;
          break;
        }
      }
      
      if (foundRowIndex !== -1) {
        // Escribir "Si" y la hora en la columna R (Columna 18)
        var nowStr = new Date().toLocaleTimeString();
        sheet.getRange(foundRowIndex, 18).setValue("Si (" + nowStr + ")");
        SpreadsheetApp.flush();
        return ContentService.createTextOutput(JSON.stringify({ status: "success", message: "Entrada registrada" }))
                             .setMimeType(ContentService.MimeType.JSON);
      } else {
        return ContentService.createTextOutput(JSON.stringify({ status: "error", message: "Boleto no encontrado" }))
                             .setMimeType(ContentService.MimeType.JSON);
      }
    }

    // Si la acción es auto-registro express en puerta (día del evento, no envía correo)
    if (data.action === 'expressCheckin') {
      var sheet = activeSpreadsheet.getSheetByName("Conferencia") || activeSpreadsheet.getActiveSheet();
      var now = new Date();
      var timezone = Session.getScriptTimeZone();
      var dateFormatted = Utilities.formatDate(now, timezone, "dd/MM/yyyy");
      var timeFormatted = Utilities.formatDate(now, timezone, "hh:mm:ss a");

      var ticketCode = data.ticketCode;
      if (!ticketCode) {
        var randomDigits = Math.floor(1000 + Math.random() * 9000);
        ticketCode = "121-ICC-" + randomDigits;
      }

      var rowData = [
        dateFormatted,                // A: Fecha
        timeFormatted,                // B: Hora
        ticketCode,                   // C: Boleto
        data.firstName || "",         // D: Nombre
        data.lastName || "",          // E: Apellido
        data.email || "",             // F: Correo
        data.phone || "",             // G: Teléfono
        data.church || "Invitado",    // H: Iglesia
        data.ageGroup || "18 a 25",   // I: Rango de edad
        "No",                         // J: Interés en mercancía
        "Ninguno",                    // K: Artículos
        0,                            // L: Total mercancía
        "Conferencia Sin Filtros",    // M: Evento
        "",                           // N
        "Registro en Check-in",       // O: Notas / Comentarios
        "Si",                         // P: Asistencia confirmada
        "Registro en Puerta",         // Q: Envío
        "Si (" + timeFormatted + ")"  // R: Check-in entrada
      ];

      sheet.appendRow(rowData);
      SpreadsheetApp.flush();

      return ContentService.createTextOutput(JSON.stringify({ 
        status: "success", 
        message: "Registro y entrada completados con éxito",
        ticketCode: ticketCode
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // Si la acción es sincronización masiva en lote (batchCheckin a las 9 PM o programado)
    if (data.action === 'batchCheckin') {
      var sheet = activeSpreadsheet.getSheetByName("Conferencia") || activeSpreadsheet.getActiveSheet();
      var values = sheet.getDataRange().getValues();
      var checkinsMap = {};
      
      // data.checkins: array of { ticketCode: string, checkedInAt?: string } o array de strings
      if (data.checkins && Array.isArray(data.checkins)) {
        for (var c = 0; c < data.checkins.length; c++) {
          var item = data.checkins[c];
          var code = typeof item === 'string' ? item : item.ticketCode;
          var timeStr = (typeof item === 'object' && item.checkedInAt) ? item.checkedInAt : new Date().toLocaleTimeString();
          if (code) {
            checkinsMap[code.trim()] = timeStr;
          }
        }
      }
      
      // Actualizar los checkins existentes en columna R (18)
      for (var i = 1; i < values.length; i++) {
        var rowCode = String(values[i][2]).trim();
        if (checkinsMap[rowCode]) {
          var mark = "Si (" + checkinsMap[rowCode] + ")";
          sheet.getRange(i + 1, 18).setValue(mark);
        }
      }
      
      // Agregar nuevos registros express (expressRegistrations: array)
      if (data.expressRegistrations && Array.isArray(data.expressRegistrations)) {
        var now = new Date();
        var timezone = Session.getScriptTimeZone();
        var dateFormatted = Utilities.formatDate(now, timezone, "dd/MM/yyyy");
        var timeFormatted = Utilities.formatDate(now, timezone, "hh:mm:ss a");
        
        for (var r = 0; r < data.expressRegistrations.length; r++) {
          var reg = data.expressRegistrations[r];
          var newTicket = reg.ticketCode || ("121-ICC-" + Math.floor(1000 + Math.random() * 9000));
          var rowData = [
            reg.date || dateFormatted,
            reg.time || timeFormatted,
            newTicket,
            reg.firstName || "",
            reg.lastName || "",
            reg.email || "",
            reg.phone || "",
            reg.church || "Invitado / En Puerta",
            reg.ageGroup || "18 a 25",
            "No",
            "Ninguno",
            0,
            "Conferencia Sin Filtros",
            "",
            "Registro en Check-in Local",
            "Si",
            "Registro en Puerta",
            "Si (" + (reg.time || timeFormatted) + ")"
          ];
          sheet.appendRow(rowData);
        }
      }
      
      SpreadsheetApp.flush();
      return ContentService.createTextOutput(JSON.stringify({ 
        status: "success", 
        message: "Sincronización en lote completada con éxito." 
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // Nueva Inscripción
    var isVigilia = data.eventType === "vigilia" || (data.ticketCode && data.ticketCode.indexOf("RESET") !== -1);
    var isCena = data.eventType === "cena" || data.eventType === "compartir";
    var isCampamento = data.eventType === "campamento";

    // Bloqueo de backend: Registro del Compartir de Jóvenes cerrado por cupo lleno
    var COMPARTIR_REGISTRO_CERRADO = true;
    if (isCena && COMPARTIR_REGISTRO_CERRADO) {
      return ContentService.createTextOutput(JSON.stringify({
        status: "closed",
        message: "El registro para el Compartir de Jóvenes está cerrado porque el cupo ya se encuentra lleno."
      })).setMimeType(ContentService.MimeType.JSON);
    }

    var targetSheetName = "Conferencia";
    if (isVigilia) {
      targetSheetName = "Media Vigilia";
    } else if (isCena) {
      targetSheetName = activeSpreadsheet.getSheetByName("Compartir de Jóvenes") 
        ? "Compartir de Jóvenes" 
        : (activeSpreadsheet.getSheetByName("Cena de Jóvenes") ? "Cena de Jóvenes" : "Compartir de Jóvenes");
    } else if (isCampamento) {
      targetSheetName = "Campamento";
    }

    var sheet = activeSpreadsheet.getSheetByName(targetSheetName);

    if (!sheet) {
      sheet = activeSpreadsheet.insertSheet(targetSheetName);
      var headers = (isVigilia || isCena || isCampamento)
        ? ["Fecha", "Hora", "Código de Boleto", "Nombre", "Apellido", "Correo", "Teléfono", "Iglesia", "Rango de Edad", "Nombre del Evento"]
        : ["Fecha", "Hora", "Código de Boleto", "Nombre", "Apellido", "Correo", "Teléfono", "Iglesia", "Rango de Edad", "Interés en Mercancía", "Artículos de Mercancía", "Total de Venta", "Nombre del Evento"];
      sheet.appendRow(headers);
    }

    var now = new Date();
    var timezone = Session.getScriptTimeZone();
    var dateFormatted = Utilities.formatDate(now, timezone, "dd/MM/yyyy");
    var timeFormatted = Utilities.formatDate(now, timezone, "hh:mm:ss a");

    var rowData;
    var rowUpdated = false;

    if (isCena) {
      // Generar o preservar un código interno único (121-CENA-XXXX) para el participante
      // Esto permite que el validador de pagos y los enlaces personalizados funcionen sin colisiones,
      // mientras que al usuario en la web se le sigue indicando que no requiere boleto físico de entrada.
      var codigoInternoCena = (data.ticketCode && data.ticketCode !== "REGISTRO-CENA" && String(data.ticketCode).trim() !== "")
        ? String(data.ticketCode).trim()
        : ("121-CENA-" + Math.floor(1000 + Math.random() * 9000));

      // Si el participante confirma a través del enlace de 1 Clic enviado a su correo,
      // actualizamos su fila existente de Pre-Registro en vez de duplicarla.
      var esConfirmacionPrefill = data.isPrefillConfirmation === true || data.isPrefill === true;

      if (esConfirmacionPrefill) {
        var existingData = sheet.getDataRange().getValues();
        var targetEmail = data.email ? String(data.email).trim().toLowerCase() : "";

        for (var r = 1; r < existingData.length; r++) {
          var rowEmail = existingData[r][5] ? String(existingData[r][5]).trim().toLowerCase() : "";
          if (targetEmail && rowEmail === targetEmail) {
            var rowNum = r + 1;

            // Actualizar datos personales en su misma fila por si los modificó
            if (data.firstName) sheet.getRange(rowNum, 4).setValue(data.firstName);
            if (data.lastName) sheet.getRange(rowNum, 5).setValue(data.lastName);
            if (data.phone) sheet.getRange(rowNum, 7).setValue(data.phone);
            if (data.church) sheet.getRange(rowNum, 8).setValue(data.church);
            if (data.ageGroup) sheet.getRange(rowNum, 9).setValue(data.ageGroup);

            // Preservar código existente si ya tiene uno único, o asignarle su nuevo código interno
            var codigoActual = String(existingData[r][2] || "").trim();
            if (!codigoActual || codigoActual === "REGISTRO-CENA") {
              sheet.getRange(rowNum, 3).setValue(codigoInternoCena);
              data.ticketCode = codigoInternoCena;
            } else {
              data.ticketCode = codigoActual;
            }

            // Marcar fila como confirmada
            sheet.getRange(rowNum, 10).setValue(data.event || 'Compartir de Jóvenes ICC 2026');
            sheet.getRange(rowNum, 11).setValue("Registro Confirmado (1-Clic - " + dateFormatted + " " + timeFormatted + ")");

            rowUpdated = true;
            break;
          }
        }
      }

      // Si no fue por el enlace de prefill o no se encontró en la hoja, se prepara fila para inserción normal
      rowData = [
        dateFormatted,                // Fecha (Columna A)
        timeFormatted,                // Hora (Columna B)
        codigoInternoCena,            // Código interno único de seguimiento (Columna C)
        data.firstName,               // Nombre (Columna D)
        data.lastName,                // Apellido (Columna E)
        data.email,                   // Correo (Columna F)
        data.phone,                   // Teléfono (Columna G)
        data.church,                  // Iglesia (Columna H)
        data.ageGroup,                // Rango de Edad (Columna I)
        data.event || 'Compartir de Jóvenes ICC 2026', // Nombre del Evento (Columna J)
        "Registro Directo Enviado"    // Estado de Notificación (Columna K)
      ];
    } else if (isVigilia || isCampamento) {
      // Omit J, K, L columns (no merch)
      rowData = [
        dateFormatted,                // Fecha (Columna A)
        timeFormatted,                // Hora (Columna B)
        data.ticketCode,              // Código de Boleto (Columna C)
        data.firstName,               // Nombre (Columna D)
        data.lastName,                // Apellido (Columna E)
        data.email,                   // Correo (Columna F)
        data.phone,                   // Teléfono (Columna G)
        data.church,                  // Iglesia (Columna H)
        data.ageGroup,                // Rango de Edad (Columna I)
        data.event || (isCampamento ? 'Campamento de Jóvenes ICC 2027' : 'Media Vigilia RESET') // Nombre del Evento (Columna J)
      ];
    } else {
      // Standard Conferencia columns
      rowData = [
        dateFormatted,                // Fecha (Columna A)
        timeFormatted,                // Hora (Columna B)
        data.ticketCode,              // Código de Boleto (Columna C)
        data.firstName,               // Nombre (Columna D)
        data.lastName,                // Apellido (Columna E)
        data.email,                   // Correo (Columna F)
        data.phone,                   // Teléfono (Columna G)
        data.church,                  // Iglesia (Columna H)
        data.ageGroup,                // Rango de Edad (Columna I)
        data.interestedInMerch,       // Interés en Mercancía (Columna J)
        data.merchItems || 'Ninguno', // Artículos de Mercancía (Columna K)
        data.merchTotal || 0,         // Total de Venta (Columna L)
        data.event || 'Conferencia Sin Filtros' // Nombre del Evento (Columna M)
      ];
    }

    // Si no se actualizó una fila existente de pre-registro, se agrega una nueva fila
    if (!rowUpdated) {
      sheet.appendRow(rowData);
    }

    try {
      enviarCorreoConfirmacion(data);
    } catch (emailError) {
      console.error("Error al enviar el correo: " + emailError.toString());
    }

    return ContentService.createTextOutput(JSON.stringify({ status: 'success' }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: error.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * 2. RECIBIR CONSULTA GET (Busca un boleto por código en la columna C o devuelve todos para local-first)
 */
function doGet(e) {
  try {
    // 0. Caso de Obtener todos los asistentes para modo local ultra-rápido
    if (e.parameter.action === 'getAllAttendees' || e.parameter.getAll === 'true') {
      var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Conferencia") || SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
      var data = sheet.getDataRange().getValues();
      var attendees = [];
      
      for (var i = 1; i < data.length; i++) {
        var ticketCode = data[i][2] ? data[i][2].toString().trim() : "";
        var firstName = data[i][3] ? data[i][3].toString().trim() : "";
        var lastName = data[i][4] ? data[i][4].toString().trim() : "";
        var email = data[i][5] ? data[i][5].toString().trim() : "";
        var church = data[i][7] ? data[i][7].toString().trim() : "";
        var ageGroup = data[i][8] ? data[i][8].toString().trim() : "";
        var event = data[i][12] ? data[i][12].toString().trim() : '';
        
        var isConferencia = (event === "Conferencia Sin Filtros" || !event) && (ticketCode && ticketCode.indexOf("RESET") === -1 && ticketCode.indexOf("CENA") === -1 && ticketCode.indexOf("COMP") === -1 && ticketCode.indexOf("CAMP") === -1);
        
        if (ticketCode && isConferencia) {
          var checkedInVal = data[i][17] ? data[i][17].toString().trim() : "No";
          var isChecked = (checkedInVal !== "" && checkedInVal.toLowerCase() !== "no");
          
          attendees.push({
            ticketCode: ticketCode,
            firstName: firstName,
            lastName: lastName,
            email: email,
            church: church,
            ageGroup: ageGroup,
            checkedIn: isChecked ? "Si" : "No"
          });
        }
      }
      return ContentService.createTextOutput(JSON.stringify({ status: 'success', attendees: attendees }))
                           .setMimeType(ContentService.MimeType.JSON);
    }
    // 1. Caso de Búsqueda por Nombre, Correo o Código (Auto-registro de Entrada check-in)
    var query = e.parameter.query;
    if (query) {
      var searchStr = query.toString().trim().toLowerCase();
      var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Conferencia") || SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
      var data = sheet.getDataRange().getValues();
      var results = [];
      
      for (var i = 1; i < data.length; i++) {
        var ticketCode = data[i][2] ? data[i][2].toString() : "";
        var firstName = data[i][3] ? data[i][3].toString() : "";
        var lastName = data[i][4] ? data[i][4].toString() : "";
        var email = data[i][5] ? data[i][5].toString() : "";
        var event = data[i][12] || '';
        
        var fullName = (firstName + " " + lastName).toLowerCase();
        var isConferencia = (event === "Conferencia Sin Filtros") && (ticketCode && ticketCode.indexOf("RESET") === -1);
        
        if (isConferencia && (fullName.indexOf(searchStr) !== -1 || 
            ticketCode.toLowerCase().indexOf(searchStr) !== -1 || 
            email.toLowerCase().indexOf(searchStr) !== -1)) {
          
          var checkedIn = data[i][17] ? data[i][17].toString().trim() : "No"; // Columna R (Columna 18)
          if (checkedIn === "" || checkedIn.toLowerCase() === "no") {
            checkedIn = "No";
          } else {
            checkedIn = "Si";
          }
          
          results.push({
            firstName: firstName,
            lastName: lastName,
            email: maskEmailForSearch(email),
            ticketCode: ticketCode,
            checkedIn: checkedIn
          });
          
          if (results.length >= 10) break;
        }
      }
      return ContentService.createTextOutput(JSON.stringify({ status: 'success', results: results }))
                           .setMimeType(ContentService.MimeType.JSON);
    }

    var codeToFind = e.parameter.code;
    if (!codeToFind) {
      return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: 'Falta el código de boleto o consulta de búsqueda' }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var sheets = SpreadsheetApp.getActiveSpreadsheet().getSheets();

    for (var s = 0; s < sheets.length; s++) {
      var sheet = sheets[s];
      if (sheet.getName() === "Pre-ordenes Menú") continue;
      var data = sheet.getDataRange().getValues();

      for (var i = 1; i < data.length; i++) {
        var rowCode = String(data[i][2] || "").trim().toUpperCase();
        var rowEmail = String(data[i][5] || "").trim().toLowerCase();
        var searchUpper = String(codeToFind).trim().toUpperCase();
        var searchLower = String(codeToFind).trim().toLowerCase();

        // Buscar por código o correo electrónico como respaldo
        if (rowCode === searchUpper || (searchLower.indexOf('@') !== -1 && rowEmail === searchLower)) {
          var sheetName = sheet.getName();
          var isNoMerchSheet = sheetName === "Media Vigilia" || sheetName === "Compartir de Jóvenes" || sheetName === "Cena de Jóvenes" || sheetName === "Campamento";

          var result = {
            status: 'success',
            date: data[i][0],
            time: data[i][1],
            ticketCode: data[i][2],
            firstName: data[i][3],
            lastName: data[i][4],
            email: data[i][5],
            phone: data[i][6],
            church: data[i][7],
            ageGroup: data[i][8]
          };

          if (isNoMerchSheet) {
            // Media Vigilia, Compartir, Campamento columns (no merch)
            result.interestedInMerch = 'No';
            result.merchItems = 'Ninguno';
            result.merchTotal = 0;
            result.event = data[i][9] || (sheetName === 'Compartir de Jóvenes' || sheetName === 'Cena de Jóvenes' ? 'Compartir de Jóvenes 2026' : (sheetName === 'Campamento' ? 'Campamento de Jóvenes 2027' : 'Media Vigilia RESET'));
          } else {
            // Conferencia columns (with merch)
            result.interestedInMerch = data[i][9];
            result.merchItems = data[i][10];
            result.merchTotal = data[i][11];
            result.event = data[i][12] || 'Conferencia Sin Filtros';
          }

          // Consultar el estado de pago validado y reporte
          try {
            var colsSeguimiento = asegurarColumnasSeguimientoPago(sheet);

            // Leer el valor directamente de la celda de la fila para garantizar 0 desfase de caché
            var cellPago = colsSeguimiento.colPagoValidado > 0 ? sheet.getRange(i + 1, colsSeguimiento.colPagoValidado).getValue() : "";
            var valPago = cellPago ? String(cellPago).trim() : "";

            var cellReporte = colsSeguimiento.colEstadoPago > 0 ? sheet.getRange(i + 1, colsSeguimiento.colEstadoPago).getValue() : "";
            var valReporte = cellReporte ? String(cellReporte).trim() : "";

            var valPagoUpper = valPago.toUpperCase();

            // ÚNICAMENTE la columna dedicada de administración ("Pagó / Pago Validado") define si el pago está validado
            var isPaid = valPagoUpper === "SI" || 
                         valPagoUpper === "SÍ" || 
                         valPagoUpper === "PAGADO" ||
                         valPagoUpper === "VALIDADO" ||
                         valPagoUpper === "CONFIRMADO" ||
                         (valPagoUpper !== "" && valPagoUpper !== "NO" && (
                           valPagoUpper.indexOf("PAGADO") !== -1 || 
                           valPagoUpper.indexOf("VALIDADO") !== -1 || 
                           valPagoUpper.indexOf("CONFIRMADO") !== -1
                         ));

            result.pagoValidado = valPago || "No";
            result.paymentConfirmed = isPaid ? "Si" : "No";
            result.paymentReportStatus = valReporte;
          } catch (colErr) {
            result.pagoValidado = "No";
            result.paymentConfirmed = "No";
          }

          return ContentService.createTextOutput(JSON.stringify(result))
            .setMimeType(ContentService.MimeType.JSON);
        }
      }
    }

    return ContentService.createTextOutput(JSON.stringify({ status: 'not_found', message: 'Boleto no encontrado' }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: error.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * Función auxiliar para enmascarar el correo en búsquedas públicas
 */
function maskEmailForSearch(email) {
  if (!email) return "";
  var parts = email.split("@");
  if (parts.length < 2) return "***";
  var name = parts[0];
  var domain = parts[1];
  if (name.length <= 2) return "**@" + domain;
  return name.substring(0, 2) + "***@" + domain;
}


/**
 * Función auxiliar para enmascarar el correo en búsquedas públicas
 */
function maskEmailForSearch(email) {
  if (!email) return "";
  var parts = email.split("@");
  if (parts.length < 2) return "***";
  var name = parts[0];
  var domain = parts[1];
  if (name.length <= 2) return "**@" + domain;
  return name.substring(0, 2) + "***@" + domain;
}

/**
 * 3. GENERACIÓN Y ENVÍO DE CORREO POR MAILAPP
 */
function enviarCorreoConfirmacion(data) {
  var email = data.email;
  console.log("Intentando enviar correo a: " + email);

  // Detectar si el registro es para la Media Vigilia
  var isVigilia = data.eventType === "vigilia" || (data.ticketCode && data.ticketCode.indexOf("RESET") !== -1);
  var isCena = data.eventType === "cena" || data.eventType === "compartir";
  var isCampamento = data.eventType === "campamento";

  // El Compartir de Jóvenes 2026 no requiere boleto ni QR; usa su propia plantilla con costos y cuentas ICC
  if (isCena) {
    enviarCorreoRegistroCena(data, false);
    return;
  }

  var subject = "";
  if (isVigilia) {
    subject = "🔥 ¡Registro Confirmado! Prepárate para la Media Vigilia RESET 2026";
  } else if (isCena) {
    subject = "🍽️ ¡Pre-Registro Recibido! - Compartir de Jóvenes ICC 2026";
  } else if (isCampamento) {
    subject = "🏕️ ¡Pre-Registro Recibido! - Campamento de Jóvenes ICC 2027";
  } else {
    subject = "🎫 Tu Boleto de Entrada - Sin Filtros 2026";
  }

  var ticketUrl = data.ticketUrl;
  if (!ticketUrl) {
    ticketUrl = "https://ministeriodejovenesicc.netlify.app/ticket/" + data.ticketCode;
  }

  var qrCodeUrl = "https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=" + encodeURIComponent(ticketUrl);

  var eventSubtitle = "Conferencia de Jóvenes ICC";
  var eventNameText = "SIN FILTROS 2026";
  var welcomeText = "";
  var dateTimeText = "";
  var ticketLabelText = "Código de Entrada";
  var buttonText = "Ver mi Boleto en Línea";
  var qrNoteText = "Presenta este código QR en la entrada";

  if (isVigilia) {
    eventSubtitle = "Pre-Conferencia: Media Vigilia";
    eventNameText = "RESET";
    welcomeText = "¡Hola <strong>" + data.firstName + "</strong>! 👋 ¡Que Dios te bendiga mucho!<br><br>¡Tu registro para la Media Vigilia <strong>RESET</strong> ha sido completado con éxito! 🎉<br><br>Estamos muy emocionados de que nos acompañes en este tiempo tan especial. Creemos firmemente que antes de la gran conferencia <em>Sin Filtros 2026</em>, necesitamos buscar al Señor en oración unida, interceder por la juventud y pedirle que 'reinicie' (RESET) nuestros corazones en Su presencia. ¡Ven con el corazón expectante! 🙌✨";
    dateTimeText = "Sábado 22 Agosto, 2026 - 06:00 PM";
  } else if (isCena) {
    eventSubtitle = "Pre-Registro: Compartir de Jóvenes ICC";
    eventNameText = "COMPARTIR DE JÓVENES ICC 2026";
    welcomeText = "¡Hola <strong>" + data.firstName + "</strong>! 👋 ¡Que Dios te bendiga mucho!<br><br>Hemos recibido con éxito tu solicitud de pre-registro para el <strong>Compartir de Jóvenes ICC 2026</strong>. 🎉<br><br>Te recordamos que esta actividad tendrá un costo. Una vez se abran las inscripciones formales, te notificaremos por correo electrónico y a través de nuestras redes sociales con los montos del evento y las instrucciones de pago para completar tu inscripción formal. ¡Asegura tu cupo temprano y acompáñanos a celebrar juntos este año de fe! 🍽️✨";
    dateTimeText = "Sábado 5 Diciembre, 2026 - 07:00 PM";
    ticketLabelText = "Código de Pre-Reserva";
    buttonText = "Ver mi Pre-Registro en Línea";
    qrNoteText = "Código QR de referencia para tu pre-registro";
  } else if (isCampamento) {
    eventSubtitle = "Pre-Registro: Campamento ICC 2027";
    eventNameText = "CAMPAMENTO JÓVENES ICC 2027";
    welcomeText = "¡Hola <strong>" + data.firstName + "</strong>! 👋 ¡Que Dios te bendiga mucho!<br><br>Hemos recibido con éxito tu solicitud de pre-registro para el <strong>Campamento de Jóvenes ICC 2027</strong>. 🏕️<br><br>Te recordamos que esta actividad tendrá un costo. Una vez se abran las inscripciones formales, te notificaremos por correo electrónico y a través de nuestras redes sociales con los montos del evento y las instrucciones de pago para completar tu inscripción formal. ¡Asegura tu cupo temprano para que vivamos juntos este hermoso tiempo de búsqueda del Señor! 🙌🔥";
    dateTimeText = "16 al 18 de Abril, 2027 - Salida 02:00 PM";
    ticketLabelText = "Código de Pre-Reserva";
    buttonText = "Ver mi Pre-Registro en Línea";
    qrNoteText = "Código QR de referencia para tu pre-registro";
  } else {
    welcomeText = "¡Tu registro para la conferencia de jóvenes <strong>Sin Filtros 2026</strong> ha sido completado con éxito!";
    dateTimeText = "Sábado 29 Agosto, 2026 - 03:00 PM";
  }

  var merchHtml = "";
  if (!isVigilia && !isCena && !isCampamento && data.interestedInMerch === "Sí" && data.merchTotal > 0) {
    var totalVal = "RD$ " + Number(data.merchTotal).toLocaleString();

    // Generar bloque HTML de imágenes si vienen en data
    var imagesHtml = "";
    if (data.merchImageUrls) {
      var urls = data.merchImageUrls.split(",");
      imagesHtml = '<div style="margin-top: 12px; font-size: 0;">';
      for (var u = 0; u < urls.length; u++) {
        var url = urls[u].trim();
        if (url) {
          var safeUrl = encodeURI(decodeURI(url));
          imagesHtml += '<img src="' + safeUrl + '" alt="Producto reservado" width="80" height="80" style="width: 80px; height: 80px; object-fit: cover; border-radius: 8px; border: 1px solid #333333; margin-right: 8px; margin-bottom: 8px; display: inline-block;" />';
        }
      }
      imagesHtml += '</div>';
    }

    merchHtml = `
      <tr>
        <td style="padding-top: 16px;">
          <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #141414; border: 1px dashed #333333; border-radius: 12px; padding: 20px;">
            <tr>
              <td style="font-size: 14px; font-weight: bold; color: #ffffff; padding-bottom: 8px;">
                🛍️ Mercancía Oficial Reservada
              </td>
            </tr>
            <tr>
              <td style="font-size: 13px; color: #aaaaaa; padding-bottom: 12px; line-height: 1.4;">
                ${data.merchItems}
                ${imagesHtml}
              </td>
            </tr>
            <tr>
              <td style="border-top: 1px solid #222222; padding-top: 10px;">
                <table width="100%" border="0" cellspacing="0" cellpadding="0" style="font-size: 13px; color: #cccccc;">
                  <tr>
                    <td>Pago Requerido (100%):</td>
                    <td align="right" style="color: #ffffff; font-weight: bold;">${totalVal}</td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="font-size: 11px; color: #888888; padding-top: 12px; line-height: 1.4;">
                <strong>Instrucciones de Pago:</strong><br>
                Deposita o transfiere el monto total e indica como concepto: <strong>${data.ticketCode} - ${data.firstName} ${data.lastName}</strong>.<br><br>
                • <strong>Banreservas (Ahorro):</strong> <code>9607274318</code> &mdash; Joelmary Hernandez &mdash; Cédula: 402-3603056-1<br>
                • <strong>Banco Popular (Corriente):</strong> <code>836288449</code> &mdash; David J. Chez &mdash; Cédula: 402-0037969-7<br><br>
                Una vez recibido el pago, estaremos contactando cuando esté listo y disponible para retirar en la iglesia.<br><br>
                <strong style="color: #f87171;">⚠️ Fecha límite de pago: 09 de agosto de 2026.</strong><br>
                Por favor, completa tu pago a tiempo. Pasada esta fecha, las reservas no pagadas se cancelarán automáticamente y no podremos garantizar la disponibilidad de tus artículos.<br><br>
                <a href="https://wa.me/18096299236?text=COMPROBANTE%20DE%20PAGO%20-%20REGISTRO%20CONFERENCIA%0A%0AAsistente%3A%20${encodeURIComponent(data.firstName + ' ' + data.lastName)}%0ACódigo%20de%20Boleto%3A%20${encodeURIComponent(data.ticketCode)}" target="_blank" style="color: #ffffff; font-weight: bold; text-decoration: underline;">Enviar comprobante por WhatsApp al (809) 629-9236</a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    `;
  }

  // Design variables matching the specific event (Vigilia vs Conferencia stages)
  var theme = getEmailTheme(isVigilia, data.activeTheme);
  
  if (isCena) {
    theme = {
      outerBg: "#030202",
      cardBg: "#0b0a0a",
      cardBorderColor: "#3c102a",
      detailsBg: "#141012",
      detailsBorderColor: "#54133b",
      accentColorText: "#db2777",
      textColorMuted: "#a68597",
      textCodeColor: "#fdd6eb",
      headerColor: "#db2777"
    };
  } else if (isCampamento) {
    theme = {
      outerBg: "#020302",
      cardBg: "#0a0b0a",
      cardBorderColor: "#103c20",
      detailsBg: "#101411",
      detailsBorderColor: "#13542b",
      accentColorText: "#059669",
      textColorMuted: "#85a68e",
      textCodeColor: "#d6fde3",
      headerColor: "#059669"
    };
  }

  var outerBg = theme.outerBg;
  var cardBg = theme.cardBg;
  var cardBorderColor = theme.cardBorderColor;
  var detailsBg = theme.detailsBg;
  var detailsBorderColor = theme.detailsBorderColor;
  var accentColorText = theme.accentColorText;
  var textColorMuted = theme.textColorMuted;
  var textCodeColor = theme.textCodeColor;
  var headerColor = theme.headerColor;

  var htmlBody = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
    </head>
    <body style="background-color: ${outerBg}; color: #ffffff; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
      <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: ${outerBg}; padding: 40px 20px;">
        <tr>
          <td align="center">
            <table width="100%" max-width="500" border="0" cellspacing="0" cellpadding="0" style="max-width: 500px; background-color: ${cardBg}; border: 1px solid ${cardBorderColor}; border-radius: 16px; padding: 32px; text-align: left;">
              <tr>
                <td align="center" style="padding-bottom: 24px; border-bottom: 1px solid ${cardBorderColor};">
                  <div style="color: ${textColorMuted}; font-size: 11px; text-transform: uppercase; letter-spacing: 2px; margin-bottom: 6px;">${eventSubtitle}</div>
                  <div style="font-size: 24px; font-weight: 800; color: ${headerColor}; letter-spacing: -0.5px;">${eventNameText}</div>
                  <div style="color: #666666; font-size: 13px; margin-top: 4px;">OneTwentyOne</div>
                </td>
              </tr>
              <tr>
                <td style="font-size: 15px; color: #dddddd; line-height: 1.6; padding: 24px 0 16px 0;">
                  Hola <strong>${data.firstName}</strong>,<br><br>
                  ${welcomeText}
                </td>
              </tr>
              <tr>
                <td>
                  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: ${detailsBg}; border: 1px solid ${detailsBorderColor}; border-radius: 12px; padding: 20px;">
                    <tr>
                      <td style="font-size: 11px; color: ${textColorMuted}; padding-bottom: 2px;">Asistente</td>
                    </tr>
                    <tr>
                      <td style="font-size: 15px; font-weight: bold; color: #ffffff; padding-bottom: 12px;">${data.firstName} ${data.lastName}</td>
                    </tr>
                    <tr>
                      <td style="font-size: 11px; color: ${textColorMuted}; padding-bottom: 2px;">${ticketLabelText}</td>
                    </tr>
                    <tr>
                      <td style="font-size: 16px; font-weight: bold; font-family: monospace; color: ${textCodeColor}; padding-bottom: 12px; letter-spacing: 0.5px;">${data.ticketCode}</td>
                    </tr>
                    <tr>
                      <td style="font-size: 11px; color: ${textColorMuted}; padding-bottom: 2px;">Fecha y Hora</td>
                    </tr>
                    <tr>
                      <td style="font-size: 14px; color: #ffffff; padding-bottom: 12px;">${dateTimeText}</td>
                    </tr>
                    <tr>
                      <td style="font-size: 11px; color: ${textColorMuted}; padding-bottom: 2px;">Lugar</td>
                    </tr>
                    <tr>
                      <td style="font-size: 13px; color: #ffffff; padding-bottom: 12px; line-height: 1.4;">
                        Iglesia De Convertidos a Cristo (ICC)<br>
                        C/ Dr. Núñez Domínguez #30, La Julia, Santo Domingo
                      </td>
                    </tr>
                    <tr>
                      <td align="center" style="padding-top: 16px; border-top: 1px solid ${cardBorderColor};">
                        <img src="${qrCodeUrl}" alt="QR Entrada" width="150" height="150" style="border: 4px solid #ffffff; border-radius: 6px; display: block; margin: 0 auto;" />
                        <span style="font-size: 11px; color: ${textColorMuted}; display: block; margin-top: 8px; margin-bottom: 8px;">${qrNoteText}</span>
                        <a href="${ticketUrl}" target="_blank" style="font-size: 13px; color: ${accentColorText}; font-weight: bold; text-decoration: underline; display: block;">${buttonText}</a>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
              ${merchHtml}
              <tr>
                <td style="padding-top: 24px; font-size: 12px; color: ${textColorMuted}; line-height: 1.5; border-top: 1px solid ${cardBorderColor}; margin-top: 24px;">
                  Si tienes alguna duda o necesitas modificar tus datos de registro, escríbenos a nuestra cuenta de Instagram <a href="https://www.instagram.com/onetwentyoneicc" target="_blank" style="color: #ffffff; text-decoration: underline;">@onetwentyoneicc</a>.
                </td>
              </tr>
            </table>
            <table width="100%" max-width="500" border="0" cellspacing="0" cellpadding="0" style="max-width: 500px; text-align: center; margin-top: 20px;">
              <tr>
                <td style="font-size: 10px; color: #555555; line-height: 1.4;">
                  Este correo fue enviado automáticamente por tu registro en la plataforma de OneTwentyOne.<br>
                  © 2026 Iglesia De Convertidos a Cristo. Todos los derechos reservados.
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;

  var senderName = "Sin Filtros 2026";
  if (isVigilia) senderName = "Media Vigilia RESET";
  else if (isCena) senderName = "Compartir de Jóvenes";
  else if (isCampamento) senderName = "Campamento de Jóvenes";

  MailApp.sendEmail({
    to: email,
    subject: subject,
    htmlBody: htmlBody,
    name: senderName
  });

  console.log("Correo enviado con éxito.");
}

/**
 * Retorna las variables de diseño para el correo según el evento y la fecha actual o el tema activo.
 */
function getEmailTheme(isVigilia, activeThemeOverride) {
  var now = new Date();
  var isAugust1st2026OrLater = now >= new Date(2026, 7, 1); // 0-indexed month: 7 = August
  var isAugust24th2026OrLater = now >= new Date(2026, 7, 24);

  var isOrange = activeThemeOverride === 'orange' || (!activeThemeOverride && isAugust24th2026OrLater);
  var isYellow = activeThemeOverride === 'yellow' || (!activeThemeOverride && isAugust1st2026OrLater && !isAugust24th2026OrLater);

  if (activeThemeOverride === 'classic') {
    isOrange = false;
    isYellow = false;
  }

  // Default Conferencia colors (Stage 1)
  var theme = {
    outerBg: "#000000",
    cardBg: "#0a0a0a",
    cardBorderColor: "#222222",
    detailsBg: "#111111",
    detailsBorderColor: "#333333",
    accentColorText: "#ffffff",
    textColorMuted: "#888888",
    textCodeColor: "#ffffff",
    headerColor: "#ffffff"
  };

  if (isVigilia) {
    theme.outerBg = "#030202";
    theme.cardBg = "#0b0a0a";
    theme.cardBorderColor = "#3c1910";
    theme.detailsBg = "#141110";
    theme.detailsBorderColor = "#542013";
    theme.accentColorText = "#FF3800";
    theme.textColorMuted = "#a69385";
    theme.textCodeColor = "#fddfd6";
    theme.headerColor = "#FF3800"; // RESET Red-Orange
  } else if (isOrange) {
    // Stage 3: Orange Theme
    theme.outerBg = "#030202"; // Negro PDF
    theme.cardBg = "#0b0a0a";
    theme.cardBorderColor = "#3c1910";
    theme.detailsBg = "#141110";
    theme.detailsBorderColor = "#542013";
    theme.accentColorText = "#FF3800"; // Naranja PDF
    theme.textColorMuted = "#a69385"; // Muted Crema/Silver
    theme.textCodeColor = "#E1D2BD"; // Crema PDF
    theme.headerColor = "#FF3800"; // Naranja PDF
  } else if (isYellow) {
    // Stage 2: Yellow Theme
    theme.outerBg = "#030202"; // Negro PDF
    theme.cardBg = "#0b0a09";
    theme.cardBorderColor = "#3c3310";
    theme.detailsBg = "#141310";
    theme.detailsBorderColor = "#544613";
    theme.accentColorText = "#F8C118"; // Amarillo PDF
    theme.textColorMuted = "#a6a085"; // Muted Crema/Silver
    theme.textCodeColor = "#E1D2BD"; // Crema PDF
    theme.headerColor = "#F8C118"; // Amarillo PDF
  }

  return theme;
}
/**
 * Retorna las variables de diseño para el correo según el evento y la fecha actual o el tema activo.
 */
function getEmailTheme(isVigilia, activeThemeOverride) {
  var now = new Date();
  var isAugust1st2026OrLater = now >= new Date(2026, 7, 1);
  var isAugust24th2026OrLater = now >= new Date(2026, 7, 24);

  var isOrange = activeThemeOverride === 'orange' || (!activeThemeOverride && isAugust24th2026OrLater);
  var isYellow = activeThemeOverride === 'yellow' || (!activeThemeOverride && isAugust1st2026OrLater && !isAugust24th2026OrLater);

  if (activeThemeOverride === 'classic') {
    isOrange = false;
    isYellow = false;
  }

  var theme = {
    outerBg: "#000000",
    cardBg: "#0a0a0a",
    cardBorderColor: "#222222",
    detailsBg: "#111111",
    detailsBorderColor: "#333333",
    accentColorText: "#ffffff",
    textColorMuted: "#888888",
    textCodeColor: "#ffffff",
    headerColor: "#ffffff"
  };

  if (isVigilia) {
    theme.outerBg = "#030202";
    theme.cardBg = "#0b0a0a";
    theme.cardBorderColor = "#3c1910";
    theme.detailsBg = "#141110";
    theme.detailsBorderColor = "#542013";
    theme.accentColorText = "#FF3800";
    theme.textColorMuted = "#a69385";
    theme.textCodeColor = "#fddfd6";
    theme.headerColor = "#FF3800";
  } else if (isOrange) {
    theme.outerBg = "#030202";
    theme.cardBg = "#0b0a0a";
    theme.cardBorderColor = "#3c1910";
    theme.detailsBg = "#141110";
    theme.detailsBorderColor = "#542013";
    theme.accentColorText = "#FF3800";
    theme.textColorMuted = "#a69385";
    theme.textCodeColor = "#E1D2BD";
    theme.headerColor = "#FF3800";
  } else if (isYellow) {
    theme.outerBg = "#030202";
    theme.cardBg = "#0b0a09";
    theme.cardBorderColor = "#3c3310";
    theme.detailsBg = "#141310";
    theme.detailsBorderColor = "#544613";
    theme.accentColorText = "#F8C118";
    theme.textColorMuted = "#a6a085";
    theme.textCodeColor = "#E1D2BD";
    theme.headerColor = "#F8C118";
  }

  return theme;
}

/**
 * 4. FUNCIÓN AUXILIAR PARA FORZAR PERMISOS
 */
function probarPermisos() {
  var adminEmail = "kevito.valdez@gmail.com";
  MailApp.sendEmail(adminEmail, "Prueba de Permisos - Jóvenes ICC", "Si lees esto, los permisos de envío de correo están 100% activos para la cuenta.");
  SpreadsheetApp.getUi().alert("Prueba de permisos de correo enviada a " + adminEmail);
}

/**
 * 5. MENÚ DE ADMINISTRACIÓN EN GOOGLE SHEETS
 * Aparece en la barra superior al abrir o recargar la hoja de cálculo.
 */
function onOpen() {
  var ui = SpreadsheetApp.getUi();

  // Submenú de pruebas para Compartir de Jóvenes 2026 (todos los envíos van directamente a kevito.valdez@gmail.com)
  var pruebasCenaMenu = ui.createMenu('Pruebas')
    .addItem('1. Enviar Prueba: Primer Envío (Inscripciones Abiertas)', 'enviarPruebaCenaPreRegistrados')
    .addItem('2. Enviar Prueba: Segundo Envío / Paso Final (Título Diferente)', 'enviarPruebaCenaSegundoMensaje')
    .addItem('3. Enviar Prueba: Confirmación de Nuevo Registro', 'enviarPruebaCenaNuevoRegistro')
    .addItem('4. Enviar Prueba: Recordatorio de Pago (Antes del 30)', 'probarCorreoRecordatorioPago')
    .addItem('5. Enviar Prueba: Detalles y Temática del Compartir', 'probarCorreoCompartirJovenes')
    .addSeparator()
    .addItem('6. Probar Permisos de Correo', 'probarPermisos')
    .addItem('📊 Consultar correos restantes hoy', 'consultarCorreosRestantes');

  // Menú principal de Compartir de Jóvenes 2026
  var cenaMenu = ui.createMenu('Compartir de Jóvenes 2026')
    .addItem('1. Enviar Masivo: Info de Registro y Pago a Pre-Registrados', 'enviarMasivoCenaPreRegistrados')
    .addItem('2. Enviar Recordatorio Masivo de Pago (Antes del 30)', 'enviarRecordatorioMasivoPago')
    .addItem('3. Enviar Masivo: Detalles y Temática del Compartir', 'enviarMasivoCompartirJovenes')
    .addSeparator()
    .addItem('🔢 Asignar códigos internos a inscritos sin código', 'asignarCodigosInternosFaltantes')
    .addSeparator()
    .addSubMenu(pruebasCenaMenu);

  // Registrar el menú principal en la interfaz
  ui.createMenu('OneTwentyOne - Admin')
    .addSubMenu(cenaMenu)
    .addSeparator()
    .addItem('📢 Enviar Recordatorio Masivo de Pago (Antes del 30)', 'enviarRecordatorioMasivoPago')
    .addItem('🔢 Asignar códigos internos a inscritos sin código', 'asignarCodigosInternosFaltantes')
    .addItem('🏷️ Insertar notas de ayuda en cada columna', 'aplicarNotasExplicativasEncabezadosMenu')
    .addSeparator()
    .addItem('📊 Consultar correos restantes hoy', 'consultarCorreosRestantes')
    .addToUi();
}

/**
 * Envía el correo del Compartir de Jóvenes 2026 ("Christmas x Grace") SIN boleto ni QR,
 * incluyendo el afiche oficial, costo de RD$ 350 p/p y cuentas bancarias de ICC
 * (omitiendo la cuenta de ahorros del Banco Popular).
 * 
 * @param {Object} data - Datos del participante (firstName, lastName, email, phone, church, ageGroup, isReenvio)
 * @param {boolean} isPreRegistrado - true si es para alguien que ya hizo el Pre-Registro; false si acaba de registrarse
 * @param {boolean} [isReenvio] - true si ya se le había enviado un primer correo previamente (aplica título y mensaje diferenciados)
 */
function enviarCorreoRegistroCena(data, isPreRegistrado, isReenvio) {
  var email = data.email;
  var firstName = data.firstName || "Joven";
  var lastName = data.lastName || "";
  var fullName = (firstName + " " + lastName).trim();
  var phone = data.phone || "";
  var church = data.church || "Iglesia De Convertidos a Cristo";
  var ageGroup = data.ageGroup || "";
  var esSegundoEnvio = isReenvio || data.isReenvio || false;

  var subject = isPreRegistrado
    ? (esSegundoEnvio
        ? "🎄 Paso Final: Confirma tu Registro Oficial en 1 Clic - Compartir de Jóvenes 2026 (Christmas x Grace)"
        : "🎄 ¡Inscripciones Abiertas! Confirma tu Registro Oficial en 1 Clic - Compartir de Jóvenes 2026 (Christmas x Grace)")
    : "🎄 ¡Registro Confirmado! - Compartir de Jóvenes ICC 2026 (Christmas x Grace)";

  var flyerUrl = "https://ministeriodejovenesicc.netlify.app/cena-jovenes-2026.jpeg";

  // Enlace con parámetros de pre-rellenado para confirmación automática en 1 clic
  var prefillParams = [
    "event=cena",
    "prefill=1",
    "fn=" + encodeURIComponent(firstName),
    "ln=" + encodeURIComponent(lastName),
    "em=" + encodeURIComponent(email),
    "ph=" + encodeURIComponent(phone),
    "ch=" + encodeURIComponent(church),
    "ag=" + encodeURIComponent(ageGroup)
  ].join("&");
  var prefillUrl = "https://ministeriodejovenesicc.netlify.app/registro?" + prefillParams + "#confirmar";
  var registroUrl = isPreRegistrado ? prefillUrl : "https://ministeriodejovenesicc.netlify.app/registro?event=cena";
  var copiarDatosUrl = "https://ministeriodejovenesicc.netlify.app/registro?event=cena&copy=datos";
  var googleMapsUrl = "https://maps.app.goo.gl/Fu3FiZrv18pzMzdU6";
  var mailtoSubject = encodeURIComponent("Comprobante de Pago - Compartir de Jóvenes 2026 - " + fullName);
  var mailtoBody = encodeURIComponent(
    "Hola, bendiciones.\n\nAdjunto el comprobante de pago del Compartir de Jóvenes 2026 (\"Christmas x Grace\" - RD$ 350 p/p).\n\n• Participante: " + fullName + "\n• Actividad: Compartir de Jóvenes ICC 2026\n• Monto: RD$ 350\n\n¡Muchas gracias!"
  );
  var mailtoPagoUrl = "mailto:secretaria@convertidosacristo.org?subject=" + mailtoSubject + "&body=" + mailtoBody;

  var introHtml = isPreRegistrado
    ? (esSegundoEnvio
        ? `¡Hola <strong>${firstName}</strong>! 👋 ¡Que Dios te bendiga mucho!<br><br>
           Te escribimos nuevamente para compartirte un <strong>enlace directo de confirmación en 1 solo clic</strong> para nuestro <strong>Compartir de Jóvenes ICC 2026: "Christmas x Grace" (Siervos x Jotapece)</strong>. 🎉<br><br>
           Como ya habías realizado tu Pre-Registro, tus datos están listos en la web para que puedas formalizar tu inscripción oficial sin tener que escribir nada manualmente. Te recordamos que <strong>este compartir NO requerirá boleto físico de entrada</strong>. A continuación puedes confirmar tu registro en 1 clic y ver las cuentas bancarias para tu pago:`
        : `¡Hola <strong>${firstName}</strong>! 👋 ¡Que Dios te bendiga mucho!<br><br>
           Te escribimos porque realizaste tu <strong>Pre-Registro</strong> para nuestro esperado <strong>Compartir de Jóvenes ICC 2026: "Christmas x Grace" (Siervos x Jotapece)</strong>. 🎉<br><br>
           ¡Ya están abiertas las inscripciones oficiales! Te informamos que <strong>este compartir NO requerirá ningún tipo de boleto o ticket de entrada</strong>. Para facilitarte todo, hemos preparado un enlace con tus datos listos para que confirmes tu registro en 1 solo clic. A continuación te compartimos toda la información necesaria, el costo oficial y las cuentas bancarias de la iglesia:`)
    : `¡Hola <strong>${firstName}</strong>! 👋 ¡Que Dios te bendiga mucho!<br><br>
       ¡Hemos recibido con éxito tu registro para nuestro <strong>Compartir de Jóvenes ICC 2026: "Christmas x Grace" (Siervos x Jotapece)</strong>! 🎉<br><br>
       Te recordamos que <strong>esta actividad NO requiere ningún tipo de boleto o ticket de entrada</strong>; tus datos ya han quedado anotados en nuestra lista oficial de participantes.<br><br>
       A continuación te compartimos el resumen de la actividad y las cuentas bancarias oficiales de la iglesia para realizar tu pago:`;

  // Botón superior destacado para confirmación en 1 clic
  var preRegTopCtaHtml = isPreRegistrado
    ? `<tr>
         <td style="padding: 10px 0 20px 0;">
           <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #122c1e; border: 2px solid #ef4444; border-radius: 14px; padding: 20px; text-align: center;">
             <tr>
               <td align="center">
                 <div style="color: #86efac; font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; font-weight: 800; margin-bottom: 6px;">
                   ${esSegundoEnvio ? "✨ ENLACE DIRECTO DE CONFIRMACIÓN" : "✨ TUS DATOS DEL PRE-REGISTRO YA ESTÁN LISTOS"}
                 </div>
                 <div style="color: #ffffff; font-size: 17px; font-weight: 800; margin-bottom: 8px;">
                   ¡Confirma tu cupo oficial con 1 solo clic!
                 </div>
                 <div style="color: #d1fae5; font-size: 13px; line-height: 1.5; margin-bottom: 16px; max-width: 440px;">
                   ${esSegundoEnvio
                     ? "Tus datos del pre-registro ya están cargados. Solo haz clic en el botón de abajo para asegurar tu lugar sin tener que volver a escribir nada:"
                     : "Para facilitarte todo, hemos preparado este enlace con tus datos ya cargados. Toca el botón y confirma tu registro sin volver a escribir nada manualmente:"}
                 </div>
                 <a href="${prefillUrl}" target="_blank" style="background-color: #ef4444; color: #ffffff; display: inline-block; padding: 15px 30px; font-weight: 900; border-radius: 50px; text-decoration: none; font-size: 15px; letter-spacing: 0.3px; box-shadow: 0 4px 16px rgba(239, 68, 68, 0.45);">
                   🎄 Confirmar Mi Registro en 1 Clic
                 </a>
                 <div style="color: #9ca3af; font-size: 11px; margin-top: 10px;">
                   (Te llevará a la página oficial con tu formulario ya completado para confirmar)
                 </div>
               </td>
             </tr>
           </table>
         </td>
       </tr>`
    : "";

  var preRegButtonHtml = isPreRegistrado
    ? `<tr>
         <td align="center" style="padding: 20px 0 8px 0;">
           <a href="${prefillUrl}" target="_blank" style="background-color: #ef4444; color: #ffffff; display: inline-block; padding: 14px 28px; font-weight: 800; border-radius: 50px; text-decoration: none; font-size: 14px; letter-spacing: 0.4px;">
             🎄 Ir a Confirmar Registro Oficial con mis Datos
           </a>
         </td>
       </tr>`
    : "";

  var htmlBody = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
    </head>
    <body style="background-color: #07140d; color: #ffffff; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
      <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #07140d; padding: 40px 20px;">
        <tr>
          <td align="center">
            <table width="100%" max-width="520" border="0" cellspacing="0" cellpadding="0" style="max-width: 520px; background-color: #0d2116; border: 1px solid #1f4731; border-radius: 16px; padding: 32px; text-align: left;">
              <tr>
                <td align="center" style="padding-bottom: 24px; border-bottom: 1px solid #1f4731;">
                  <div style="color: #86efac; font-size: 11px; text-transform: uppercase; letter-spacing: 2px; margin-bottom: 6px;">Siervos x Jotapece · Jóvenes ICC</div>
                  <div style="font-size: 26px; font-weight: 900; color: #ef4444; letter-spacing: -0.5px;">CHRISTMAS x GRACE</div>
                  <div style="color: #d1fae5; font-size: 13px; margin-top: 4px; font-weight: 600;">Compartir de Jóvenes 2026</div>
                </td>
              </tr>

              <!-- Flyer Oficial del Compartir de Jóvenes -->
              <tr>
                <td align="center" style="padding-top: 24px;">
                  <img src="${flyerUrl}" alt="Compartir de Jóvenes 2026 - Christmas x Grace" style="width: 100%; max-width: 100%; height: auto; border-radius: 12px; border: 1px solid #1f4731; display: block;" />
                </td>
              </tr>

              <!-- Mensaje de Bienvenida / Notificación -->
              <tr>
                <td style="font-size: 15px; color: #e5e7eb; line-height: 1.6; padding: 24px 0 16px 0;">
                  ${introHtml}
                </td>
              </tr>

              ${preRegTopCtaHtml}

              <!-- Resumen del Evento (Sin Boleto / Sin QR) -->
              <tr>
                <td>
                  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #122c1e; border: 1px solid #235338; border-radius: 12px; padding: 20px;">
                    <tr>
                      <td style="font-size: 11px; color: #86efac; text-transform: uppercase; letter-spacing: 1px; padding-bottom: 2px;">Participante</td>
                    </tr>
                    <tr>
                      <td style="font-size: 16px; font-weight: bold; color: #ffffff; padding-bottom: 12px;">${fullName}</td>
                    </tr>
                    <tr>
                      <td style="font-size: 11px; color: #86efac; text-transform: uppercase; letter-spacing: 1px; padding-bottom: 2px;">Fecha y Hora</td>
                    </tr>
                    <tr>
                      <td style="font-size: 14px; color: #ffffff; font-weight: 600; padding-bottom: 12px;">Sábado 05 de Diciembre, 2026 &mdash; 07:00 PM</td>
                    </tr>
                    <tr>
                      <td style="font-size: 11px; color: #86efac; text-transform: uppercase; letter-spacing: 1px; padding-bottom: 2px;">Costo por Persona</td>
                    </tr>
                    <tr>
                      <td style="font-size: 20px; font-weight: 900; color: #ef4444; padding-bottom: 12px;">RD$ 350 P/P</td>
                    </tr>
                    <tr>
                      <td style="font-size: 11px; color: #86efac; text-transform: uppercase; letter-spacing: 1px; padding-bottom: 2px;">Código de Vestimenta</td>
                    </tr>
                    <tr>
                      <td style="font-size: 13px; color: #fde047; font-weight: 700; padding-bottom: 12px; line-height: 1.6;">
                        👗 Código de vestimenta: ¡Tu pijama favorita!<br>
                        <span style="color: #e5e7eb; font-weight: normal; font-size: 12.5px;">
                          Para mantener un ambiente familiar, cómodo y respetuoso, te pedimos que tu pijama sea modesta (pantalones largos o tipo pants y camisetas holgadas).<br><br>
                          <strong style="color: #fca5a5;">🚫 Qué NO se debe llevar:</strong><br>
                          • <strong>NO</strong> ninguna clase de short.<br>
                          • <strong>NO</strong> transparencias ni encajes reveladores.<br>
                          • <strong>NO</strong> escotes pronunciados ni blusas de tirantes finos.<br>
                          • <strong>NO</strong> ropa muy ceñida o ajustada (leggings sin cubrir, crop tops).<br>
                          • <strong>NO</strong> batas cortas o prendas tipo lencería.<br><br>
                          💡 <em>¿No tienes pijama?</em> ¡No te preocupes! Puedes asistir en <strong>jean y abrigo</strong>.<br><br>
                          ¡La idea es estar cómodos y abrigaditos con pudor! 🧸
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <td style="font-size: 11px; color: #86efac; text-transform: uppercase; letter-spacing: 1px; padding-bottom: 2px;">Iglesia</td>
                    </tr>
                    <tr>
                      <td style="font-size: 13px; color: #ffffff; padding-bottom: 12px;">${church}</td>
                    </tr>
                    <tr>
                      <td style="font-size: 11px; color: #86efac; text-transform: uppercase; letter-spacing: 1px; padding-bottom: 2px;">Lugar y Ubicación</td>
                    </tr>
                    <tr>
                      <td style="font-size: 13px; color: #ffffff; line-height: 1.5;">
                        Iglesia De Convertidos a Cristo (ICC)<br>
                        C/ Dr. Núñez Domínguez #30, Ensanche La Julia, Santo Domingo<br>
                        <div style="margin-top: 10px;">
                          <a href="${googleMapsUrl}" target="_blank" style="background-color: #1f4731; border: 1px solid #34d399; color: #a7f3d0; display: inline-block; padding: 8px 16px; font-weight: 700; border-radius: 50px; text-decoration: none; font-size: 12px;">
                            📍 Ver Ubicación Exacta en Google Maps
                          </a>
                        </div>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- Cuentas Bancarias Oficiales de ICC (Omitiendo cuenta de ahorros del Popular) -->
              <tr>
                <td style="padding-top: 16px;">
                  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #141816; border: 1px dashed #ef4444; border-radius: 12px; padding: 20px;">
                    <tr>
                      <td style="font-size: 14px; font-weight: 800; color: #fca5a5; padding-bottom: 10px; text-transform: uppercase; letter-spacing: 0.5px;">
                        🏦 Datos de Pago y Transferencia (RD$ 350 p/p)
                      </td>
                    </tr>
                    <tr>
                      <td style="font-size: 13px; color: #e5e7eb; line-height: 1.6;">
                        Puedes realizar tu depósito o transferencia de <strong>RD$ 350 por persona</strong> a cualquiera de las siguientes cuentas corrientes de la <strong>Iglesia de Convertidos a Cristo (ICC)</strong> <span style="font-size: 11.5px; color: #9ca3af;">(toca cada recuadro para seleccionar y copiar el dato)</span>:<br><br>

                        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 12px;">
                          <tr>
                            <td style="background-color: #0b1610; border: 1px solid #264a36; border-radius: 8px; padding: 10px 12px; margin-bottom: 8px;">
                              <div style="font-size: 11px; color: #9ca3af;">Banreservas (Cuenta Corriente)</div>
                              <div style="font-size: 16px; font-weight: 800; color: #fde047; font-family: monospace; user-select: all; -webkit-user-select: all;">0102401330</div>
                            </td>
                          </tr>
                          <tr><td style="height: 8px;"></td></tr>
                          <tr>
                            <td style="background-color: #0b1610; border: 1px solid #264a36; border-radius: 8px; padding: 10px 12px;">
                              <div style="font-size: 11px; color: #9ca3af;">Banco Popular (Cuenta Corriente RD$)</div>
                              <div style="font-size: 16px; font-weight: 800; color: #fde047; font-family: monospace; user-select: all; -webkit-user-select: all;">805943297</div>
                            </td>
                          </tr>
                          <tr><td style="height: 8px;"></td></tr>
                          <tr>
                            <td style="background-color: #0b1610; border: 1px solid #264a36; border-radius: 8px; padding: 10px 12px;">
                              <div style="font-size: 11px; color: #9ca3af;">RNC ICC (Iglesia de Convertidos a Cristo)</div>
                              <div style="font-size: 15px; font-weight: 800; color: #fde047; font-family: monospace; user-select: all; -webkit-user-select: all;">424-00200-2</div>
                            </td>
                          </tr>
                          <tr><td style="height: 8px;"></td></tr>
                          <tr>
                            <td style="background-color: #0b1610; border: 1px solid #264a36; border-radius: 8px; padding: 10px 12px;">
                              <div style="font-size: 11px; color: #9ca3af;">Correo para enviar comprobante de pago</div>
                              <div style="font-size: 14px; font-weight: 800; color: #86efac; font-family: monospace; user-select: all; -webkit-user-select: all;">secretaria@convertidosacristo.org</div>
                            </td>
                          </tr>
                        </table>

                        <span style="font-size: 12px; color: #a7f3d0; display: block; margin-bottom: 14px;">💡 <em>Sugerencia: En la descripción o concepto de la transferencia coloca <strong>"Compartir Jóvenes - ${fullName}"</strong>.</em></span>

                        <!-- Botones para Copiar Datos en 1 Clic y Enviar Correo con el Pago -->
                        <table width="100%" border="0" cellspacing="0" cellpadding="0">
                          <tr>
                            <td align="center" style="padding-bottom: 10px;">
                              <a href="${copiarDatosUrl}" target="_blank" style="background-color: #eab308; color: #000000; display: block; padding: 12px 18px; font-weight: 800; border-radius: 10px; text-decoration: none; font-size: 13px; text-align: center;">
                                📋 Copiar Números de Cuenta y RNC (1 Clic en la Web)
                              </a>
                            </td>
                          </tr>
                          <tr>
                            <td align="center">
                              <a href="${mailtoPagoUrl}" style="background-color: #16a34a; color: #ffffff; display: block; padding: 12px 18px; font-weight: 800; border-radius: 10px; text-decoration: none; font-size: 13px; text-align: center;">
                                📧 Enviar Correo con el Comprobante de Pago
                              </a>
                            </td>
                          </tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              ${preRegButtonHtml}

              <tr>
                <td style="padding-top: 24px; font-size: 12px; color: #86efac; line-height: 1.5; border-top: 1px solid #1f4731; margin-top: 24px;">
                  Si tienes alguna duda o consulta sobre el Compartir de Jóvenes, escríbenos a nuestras cuentas de Instagram <a href="https://www.instagram.com/onetwentyoneicc" target="_blank" style="color: #ffffff; text-decoration: underline;">@onetwentyoneicc</a> o <a href="https://www.instagram.com/jovenes_icc" target="_blank" style="color: #ffffff; text-decoration: underline;">@jovenes_icc</a>.
                </td>
              </tr>
            </table>
            <table width="100%" max-width="520" border="0" cellspacing="0" cellpadding="0" style="max-width: 520px; text-align: center; margin-top: 20px;">
              <tr>
                <td style="font-size: 10px; color: #555555; line-height: 1.4;">
                  Este correo fue enviado automáticamente por el Ministerio de Jóvenes de la Iglesia De Convertidos a Cristo (ICC).<br>
                  © 2026 Iglesia De Convertidos a Cristo. Todos los derechos reservados.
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
    name: "Compartir de Jóvenes ICC"
  });
}

/**
 * Envía un correo de prueba al administrador con la plantilla para quienes reciben el correo por primera vez.
 */
function enviarPruebaCenaPreRegistrados() {
  var adminEmail = "kevito.valdez@gmail.com";
  try {
    enviarCorreoRegistroCena({
      email: adminEmail,
      firstName: "Kevin (Prueba 1er Envío)",
      lastName: "Valdez",
      phone: "809-555-0199",
      church: "Iglesia De Convertidos a Cristo",
      ageGroup: "18-25",
      isReenvio: false
    }, true, false);
    SpreadsheetApp.getUi().alert("Correo de prueba (Primer Envío: ¡Inscripciones Abiertas!) enviado a " + adminEmail);
  } catch (e) {
    SpreadsheetApp.getUi().alert("Error al enviar prueba: " + e.toString());
  }
}

/**
 * Envía un correo de prueba al administrador con la plantilla del Segundo Mensaje (Paso Final - Título Diferente)
 * para quienes ya habían recibido una notificación previa.
 */
function enviarPruebaCenaSegundoMensaje() {
  var adminEmail = "kevito.valdez@gmail.com";
  try {
    enviarCorreoRegistroCena({
      email: adminEmail,
      firstName: "Kevin (Prueba 2do Mensaje)",
      lastName: "Valdez",
      phone: "809-555-0199",
      church: "Iglesia De Convertidos a Cristo",
      ageGroup: "18-25",
      isReenvio: true
    }, true, true);
    SpreadsheetApp.getUi().alert("Correo de prueba (Segundo Envío: Paso Final) enviado a " + adminEmail);
  } catch (e) {
    SpreadsheetApp.getUi().alert("Error al enviar prueba: " + e.toString());
  }
}

/**
 * Envía un correo de prueba al administrador con la plantilla de confirmación para nuevos registros de la Cena.
 */
function enviarPruebaCenaNuevoRegistro() {
  var adminEmail = "kevito.valdez@gmail.com";
  try {
    enviarCorreoRegistroCena({
      email: adminEmail,
      firstName: "Kevin (Prueba Nuevo Registro)",
      lastName: "Valdez",
      phone: "809-555-0199",
      church: "Iglesia De Convertidos a Cristo",
      ageGroup: "18-25"
    }, false);
    SpreadsheetApp.getUi().alert("Correo de prueba (Nuevo Registro Compartir de Jóvenes) enviado a " + adminEmail);
  } catch (e) {
    SpreadsheetApp.getUi().alert("Error al enviar prueba: " + e.toString());
  }
}

/**
 * Botón / Función de envío masivo para todas las personas que ya hicieron el Pre-Registro
 * en la hoja "Compartir de Jóvenes" (o "Cena de Jóvenes"), enviándoles el botón de confirmación en 1 clic.
 * 
 * • A quienes ya se les envió un primer mensaje: se les envía con el título actualizado ("🎄 Paso Final: Confirma tu Registro Oficial en 1 Clic").
 * • A quienes no han recibido mensaje aún: se les envía con el título de apertura oficial ("🎄 ¡Inscripciones Abiertas! Confirma tu Registro Oficial en 1 Clic").
 */
function enviarMasivoCenaPreRegistrados() {
  var ui = SpreadsheetApp.getUi();
  var response = ui.alert(
    'Confirmación de envío masivo - Compartir de Jóvenes 2026',
    'Se enviará el correo con el botón de confirmación en 1 clic a los pre-registrados en la hoja "Compartir de Jóvenes":\n\n' +
    '• A quienes ya se les envió un primer mensaje: recibirán el correo con el título actualizado ("🎄 Paso Final: Confirma tu Registro Oficial en 1 Clic").\n' +
    '• A los nuevos pre-registrados: recibirán el correo de apertura ("🎄 ¡Inscripciones Abiertas! Confirma tu Registro Oficial en 1 Clic").\n\n' +
    '¿Deseas continuar con el envío?',
    ui.ButtonSet.YES_NO
  );

  if (response !== ui.Button.YES) {
    return;
  }

  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Compartir de Jóvenes") || 
              SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Cena de Jóvenes");
  if (!sheet) {
    ui.alert("Error", "No se encontró la hoja 'Compartir de Jóvenes' ni 'Cena de Jóvenes'.", ui.ButtonSet.OK);
    return;
  }

  var data = sheet.getDataRange().getValues();
  var countNuevos = 0;
  var countSegundoEnvio = 0;

  for (var i = 1; i < data.length; i++) {
    var firstName = data[i][3]; // Columna D: Nombre
    var lastName = data[i][4];  // Columna E: Apellido
    var email = data[i][5];     // Columna F: Correo
    var phone = data[i][6];     // Columna G: Teléfono
    var church = data[i][7];    // Columna H: Iglesia
    var ageGroup = data[i][8];  // Columna I: Rango de edad
    var estadoEnvio = data[i][10] ? String(data[i][10]).trim() : ""; // Columna K: Estado de Notificación

    // Comprobar si ya se le envió este enlace de 1 Clic
    var yaTieneEnlace1Clic = estadoEnvio.indexOf("1-Clic") !== -1;
    var yaRecibioPrimerMensaje = estadoEnvio !== "" && !yaTieneEnlace1Clic;

    // Procesar a quienes tengan correo válido y no hayan recibido aún el enlace de 1 Clic
    if (email && String(email).trim().indexOf("@") !== -1 && !yaTieneEnlace1Clic) {
      try {
        var esSegundo = yaRecibioPrimerMensaje;

        enviarCorreoRegistroCena({
          email: String(email).trim(),
          firstName: firstName,
          lastName: lastName,
          phone: phone,
          church: church,
          ageGroup: ageGroup,
          isReenvio: esSegundo
        }, true, esSegundo);

        if (esSegundo) {
          countSegundoEnvio++;
          sheet.getRange(i + 1, 11).setValue("Info 1-Clic Enviada (2do Mensaje - " + new Date().toLocaleDateString() + ")");
        } else {
          countNuevos++;
          sheet.getRange(i + 1, 11).setValue("Info 1-Clic Enviada (1er Mensaje - " + new Date().toLocaleDateString() + ")");
        }

        Utilities.sleep(150); // Pausa prudente para respetar cuota de Apps Script
      } catch (e) {
        console.error("Error enviando correo de Compartir a " + email + ": " + e.toString());
      }
    }
  }

  SpreadsheetApp.flush();
  ui.alert(
    "Proceso completado",
    "Se completó el envío de correos:\n\n" +
    "• Segundo mensaje (Paso Final - Título Diferente): " + countSegundoEnvio + "\n" +
    "• Primer mensaje (Nuevos pre-registrados): " + countNuevos + "\n" +
    "• Total enviados: " + (countSegundoEnvio + countNuevos),
    ui.ButtonSet.OK
  );
}


/**
 * 6. CONSULTAR CUOTA DE CORREOS RESTANTES
 * Muestra una alerta en Google Sheets con los correos disponibles hoy según MailApp.
 */
function consultarCorreosRestantes() {
  var cuota = MailApp.getRemainingDailyQuota();
  var ui = SpreadsheetApp.getUi();
  
  var mensaje = "📊 Tienes " + cuota + " correos disponibles para enviar hoy.\n\n" +
                "ℹ️ Información sobre límites de Google:\n" +
                "• Cuentas personales (@gmail.com): 100 correos cada 24 horas.\n" +
                "• Cuentas Google Workspace / educativas: 1,500 correos cada 24 horas.\n" +
                "• La cuota se reinicia automáticamente cada 24 horas.";
                
  ui.alert("Cuota de Correos Disponibles Hoy", mensaje, ui.ButtonSet.OK);
}

// Alias para mantener compatibilidad si se llama con el nombre anterior
function mostrarCuotaRestante() {
  consultarCorreosRestantes();
}

// Función auxiliar de compatibilidad para pre-ordenes pasadas
function enviarCorreoPreordenComida(data) {
  console.log("enviarCorreoPreordenComida omitido (actividad pasada).");
}

/**
 * =========================================================================
 * 7. SISTEMA DE RECORDATORIO DE PAGO & VALIDACIÓN (LÍMITE: 30 DE NOVIEMBRE)
 * =========================================================================
 */

/**
 * Convierte un número de columna 1-indexed (1 = A, 12 = L, 26 = Z, etc.) a su letra correspondiente.
 */
function obtenerLetraColumna(columnNumber) {
  var temp, letter = '';
  while (columnNumber > 0) {
    temp = (columnNumber - 1) % 26;
    letter = String.fromCharCode(temp + 65) + letter;
    columnNumber = Math.floor((columnNumber - temp - 1) / 26);
  }
  return letter;
}

/**
 * Asegura la existencia de las columnas de control de pago en la hoja especificada.
 * Si no existen, las añade como encabezados preservando el orden y los datos existentes.
 * 
 * Columnas de control aseguradas:
 * 1. "Pagó / Pago Validado": Columna dedicada para marcar manualmente (ej. "Sí" o "Validado").
 *    Se ubica preferiblemente en la Columna L (Columna 12).
 * 2. "Estado Pago / Reporte": Columna donde se registra el reporte del usuario.
 * 3. "Recordatorio Pago Enviado": Registro de fecha/hora de envío antispam.
 * 
 * Retorna los índices (1-based para Range de Sheets) y sus letras correspondientes.
 */
function asegurarColumnasSeguimientoPago(sheet) {
  var lastCol = Math.max(sheet.getLastColumn() || 1, 14);
  var rangeValues = sheet.getRange(1, 1, 1, lastCol).getValues();
  var headers = rangeValues[0] || [];
  
  var colPagoValidado = -1;
  var colEstadoPago = -1;
  var colRecordatorioEnvio = -1;
  
  for (var c = 0; c < headers.length; c++) {
    var h = String(headers[c] || "").trim().toLowerCase();
    if (h === "pagó / pago validado" || h === "pago validado" || h === "pagó" || h === "pago confirmado" || h === "pago verificado" || h === "validado") {
      colPagoValidado = c + 1;
    }
    if (h === "estado pago / reporte" || h === "estado pago" || h === "estado de pago" || h === "reporte pago") {
      colEstadoPago = c + 1;
    }
    if (h === "recordatorio pago enviado" || h === "recordatorio pago" || h === "recordatorio enviado") {
      colRecordatorioEnvio = c + 1;
    }
  }
  
  // 1. Columna "Pagó / Pago Validado": Verificar si Columna L (12) está disponible
  if (colPagoValidado === -1) {
    var headerL = (headers.length >= 12) ? String(headers[11] || "").trim() : "";
    var isHeaderLSystem = headerL.toLowerCase().indexOf("total") !== -1 || headerL.toLowerCase().indexOf("artículo") !== -1;
    
    if (!isHeaderLSystem && (headerL === "" || headerL.toLowerCase().indexOf("pago") !== -1 || headerL.toLowerCase().indexOf("validado") !== -1)) {
      colPagoValidado = 12; // Columna L exacta
    } else {
      colPagoValidado = sheet.getLastColumn() + 1;
    }
    
    sheet.getRange(1, colPagoValidado).setValue("Pagó / Pago Validado");
    sheet.getRange(1, colPagoValidado).setFontWeight("bold");
    sheet.getRange(1, colPagoValidado).setBackground("#bbf7d0"); // Verde menta suave
    sheet.getRange(1, colPagoValidado).setHorizontalAlignment("center");
  }
  
  // Refrescar lectura de encabezados
  lastCol = Math.max(sheet.getLastColumn() || 1, 14);
  headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0] || [];
  
  // 2. Columna "Estado Pago / Reporte"
  if (colEstadoPago === -1) {
    colEstadoPago = sheet.getLastColumn() + 1;
    sheet.getRange(1, colEstadoPago).setValue("Estado Pago / Reporte");
    sheet.getRange(1, colEstadoPago).setFontWeight("bold");
    sheet.getRange(1, colEstadoPago).setBackground("#fef08a"); // Amarillo tenue
    sheet.getRange(1, colEstadoPago).setHorizontalAlignment("center");
  }
  
  // 3. Columna "Recordatorio Pago Enviado"
  if (colRecordatorioEnvio === -1) {
    colRecordatorioEnvio = sheet.getLastColumn() + 1;
    sheet.getRange(1, colRecordatorioEnvio).setValue("Recordatorio Pago Enviado");
    sheet.getRange(1, colRecordatorioEnvio).setFontWeight("bold");
    sheet.getRange(1, colRecordatorioEnvio).setBackground("#e0e7ff"); // Azul tenue
    sheet.getRange(1, colRecordatorioEnvio).setHorizontalAlignment("center");
  }

  // Insertar o actualizar notas explicativas (tooltips) en los encabezados
  try {
    aplicarNotasExplicativasEncabezados(sheet);
  } catch (errNotas) {
    console.warn("No se pudieron insertar las notas explicativas: " + errNotas.toString());
  }
  
  return {
    colPagoValidado: colPagoValidado,
    colEstadoPago: colEstadoPago,
    colRecordatorioEnvio: colRecordatorioEnvio,
    letraPagoValidado: obtenerLetraColumna(colPagoValidado),
    letraEstadoPago: obtenerLetraColumna(colEstadoPago),
    letraRecordatorioEnvio: obtenerLetraColumna(colRecordatorioEnvio)
  };
}

/**
 * Agrega notas explicativas interactivas (tooltips de Google Sheets) a cada uno de los encabezados
 * de la fila 1 para documentar qué tipo de dato y qué valores exactos deben colocarse en cada columna.
 */
function aplicarNotasExplicativasEncabezados(sheet) {
  var targetSheet = sheet ||
                    SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Compartir de Jóvenes") ||
                    SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Cena de Jóvenes") ||
                    SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  if (!targetSheet) return;

  var lastCol = targetSheet.getLastColumn() || 1;
  var headers = targetSheet.getRange(1, 1, 1, lastCol).getValues()[0] || [];

  var notasPorColumna = {
    "fecha": "📅 COLUMNA A: Fecha de Registro\n• Tipo: Texto / Fecha (dd/MM/yyyy)\n• Valores esperados: Fecha del registro en formato día/mes/año\n• Ejemplo: 27/11/2026\n• Origen: Generado automáticamente por el formulario web al momento de registrarse.",
    
    "hora": "⏰ COLUMNA B: Hora de Registro\n• Tipo: Texto / Hora (hh:mm:ss a)\n• Valores esperados: Hora con indicador AM/PM\n• Ejemplo: 07:15:30 PM\n• Origen: Generado automáticamente en el huso horario local de República Dominicana.",
    
    "código de boleto": "🎫 COLUMNA C: Código de Boleto / Cupo\n• Tipo: Texto alfanumérico único\n• Valores esperados: Prefijo del evento + número de 4 dígitos\n• Ejemplo: 121-CENA-4892 (o REGISTRO-CENA)\n• Origen: Identificador único asignado al asistente. Se utiliza en el enlace personalizado de reporte (?code=...) y para control interno.",
    
    "nombre": "👤 COLUMNA D: Nombre(s)\n• Tipo: Texto\n• Valores esperados: Primer nombre o nombres completos del participante\n• Ejemplo: Juan Carlos\n• Origen: Completado por el usuario en el formulario web.",
    
    "apellido": "👤 COLUMNA E: Apellido(s)\n• Tipo: Texto\n• Valores esperados: Apellido(s) del participante\n• Ejemplo: Pérez Rodríguez\n• Origen: Completado por el usuario en el formulario web.",
    
    "correo": "✉️ COLUMNA F: Correo Electrónico\n• Tipo: Texto / Email\n• Valores esperados: Dirección de correo válida (con @ y dominio)\n• Ejemplo: participante@gmail.com\n• Origen: Se usa para enviar el correo de apertura de inscripciones, enlace de 1 clic y recordatorio de pago.",
    
    "teléfono": "📱 COLUMNA G: Teléfono / WhatsApp\n• Tipo: Texto / Teléfono\n• Valores esperados: Número de teléfono a 10 dígitos\n• Ejemplo: (809) 555-0123\n• Origen: Número de contacto para soporte o WhatsApp del ministerio.",
    
    "iglesia": "⛪ COLUMNA H: Iglesia de Origen\n• Tipo: Texto\n• Valores esperados: 'Iglesia De Convertidos a Cristo', 'Invitado' o congregación escrita por el usuario\n• Ejemplo: Iglesia De Convertidos a Cristo\n• Origen: Selección del asistente en el formulario de inscripción.",
    
    "rango de edad": "🎂 COLUMNA I: Rango de Edad\n• Tipo: Texto\n• Valores esperados: Rango seleccionado ('Menor de 18', '18 a 25', '26 a 35', 'Más de 35')\n• Ejemplo: 18 a 25\n• Origen: Clasificación etaria para logística de la actividad.",
    
    "nombre del evento": "🎉 COLUMNA J: Nombre de la Actividad\n• Tipo: Texto\n• Valores esperados: Nombre oficial del evento\n• Ejemplo: Compartir de Jóvenes ICC 2026\n• Origen: Parámetro del evento asignado desde la plataforma web.",
    
    "estado de notificación": "📨 COLUMNA K: Estado de Notificaciones Web\n• Tipo: Texto de Sistema (Historial)\n• Valores esperados:\n  - Info 1-Clic Enviada (1er Mensaje - [fecha])\n  - Info 1-Clic Enviada (2do Mensaje - [fecha])\n  - Registro Confirmado (1-Clic - [fecha])\n  - Registro Directo Enviado\n• Origen: Registra automáticamente qué comunicaciones de apertura o confirmación ha recibido el usuario.",
    
    "pagó / pago validado": "✅ COLUMNA L: Control de Pago Validado por el Equipo\n• Tipo: Texto (USO MANUAL ADMINISTRATIVO)\n• Valores recomendados: 'Sí' / 'Validado' / 'Confirmado' / 'No' (o dejar vacío mientras no se valide)\n• Ejemplo: Sí\n• USO PRINCIPAL:\n  Escribe 'Sí' cuando hayas comprobado el depósito o transferencia en la cuenta del banco de ICC.\n  ⭐ EFECTO: Al escribir 'Sí', el participante queda EXCLUIDO AUTOMÁTICAMENTE de cualquier correo de recordatorio de cobro.",
    
    "estado pago / reporte": "🔔 COLUMNA M: Reporte del Usuario en la Web\n• Tipo: Texto de Sistema (Generado automáticamente)\n• Valores esperados:\n  - PAGO REPORTADO POR USUARIO (Pendiente validar) [dd/MM/yyyy hh:mm a]\n  - Vacío si el participante aún no ha notificado nada\n• Origen: Se actualiza en 1 clic cuando el participante presiona 'Sí, ya realicé mi pago' en la web /reportar-pago.",
    
    "recordatorio pago enviado": "📢 COLUMNA N: Control de Envío de Recordatorios\n• Tipo: Texto de Sistema (Generado automáticamente)\n• Valores esperados:\n  - Enviado (dd/MM/yyyy hh:mm a)\n  - Vacío si aún no se le ha enviado este recordatorio\n• Origen: Marca antispam que coloca la función 'Enviar Recordatorio Masivo de Pago' para no reenviar correos duplicados.",

    "aviso compartir enviado": "🎄 COLUMNA O: Control de Envío de Detalles y Temática del Compartir\n• Tipo: Texto de Sistema (Generado automáticamente)\n• Valores esperados:\n  - Enviado (dd/MM/yyyy hh:mm a)\n  - Vacío si aún no se le ha enviado este correo\n• Origen: Marca antispam que coloca la función 'enviarMasivoCompartirJovenes' para evitar envíos duplicados."
  };

  for (var c = 0; c < headers.length; c++) {
    var headerStr = String(headers[c] || "").trim().toLowerCase();
    var notaEncontrada = null;

    for (var key in notasPorColumna) {
      if (headerStr === key || headerStr.indexOf(key) !== -1 || key.indexOf(headerStr) !== -1) {
        notaEncontrada = notasPorColumna[key];
        break;
      }
    }

    if (notaEncontrada) {
      targetSheet.getRange(1, c + 1).setNote(notaEncontrada);
    }
  }
}

/**
 * Función accionable desde el menú para insertar o refrescar las notas de ayuda en la hoja actual.
 */
function aplicarNotasExplicativasEncabezadosMenu() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Compartir de Jóvenes") || 
              SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Cena de Jóvenes") || 
              SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  asegurarColumnasSeguimientoPago(sheet);
  aplicarNotasExplicativasEncabezados(sheet);
  SpreadsheetApp.getUi().alert(
    "Notas de Ayuda Agregadas",
    "Se han insertado notas explicativas en cada uno de los encabezados de la fila 1 en la hoja \"" + sheet.getName() + "\".\n\n" +
    "Coloca el cursor del mouse sobre cada celda de encabezado para ver el tipo de dato, valores válidos y descripción.",
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}

// Alias de soporte para compatibilidad y auto-inicialización
function inicializarEncabezadosSiEsNecesario(sheet) {
  var targetSheet = sheet || 
                    SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Compartir de Jóvenes") || 
                    SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Cena de Jóvenes") || 
                    SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  return asegurarColumnasSeguimientoPago(targetSheet);
}

/**
 * 8. ASIGNAR CÓDIGOS INTERNOS A INSCRITOS EXISTENTES
 * Recorre la hoja de registros (ej. "Compartir de Jóvenes") y asigna un código único
 * con formato 121-CENA-XXXX a todas las filas que no tengan código o tengan "REGISTRO-CENA".
 * Permite que los enlaces personalizados y la validación de pagos funcionen de inmediato.
 */
function asignarCodigosInternosFaltantes() {
  var ui = SpreadsheetApp.getUi();
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Compartir de Jóvenes") || 
              SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Cena de Jóvenes") || 
              SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  
  if (!sheet) {
    ui.alert("Error", "No se encontró la hoja de registros de Compartir de Jóvenes.", ui.ButtonSet.OK);
    return;
  }

  var data = sheet.getDataRange().getValues();
  if (data.length <= 1) {
    ui.alert("Hoja sin registros", "No se encontraron filas de participantes en la hoja \"" + sheet.getName() + "\".", ui.ButtonSet.OK);
    return;
  }

  // Colección de códigos existentes para garantizar que cada uno sea estrictamente único
  var codigosExistentes = {};
  for (var i = 1; i < data.length; i++) {
    var c = String(data[i][2] || "").trim().toUpperCase();
    if (c && c !== "REGISTRO-CENA") {
      codigosExistentes[c] = true;
    }
  }

  var asignados = 0;

  for (var r = 1; r < data.length; r++) {
    var codeVal = String(data[r][2] || "").trim().toUpperCase();
    var emailVal = String(data[r][5] || "").trim();
    var nombreVal = String(data[r][3] || "").trim();

    // Si la fila tiene participante pero no tiene código único válido
    var necesitaCodigo = (codeVal === "" || codeVal === "REGISTRO-CENA" || codeVal.indexOf("121-") === -1) && (emailVal !== "" || nombreVal !== "");

    if (necesitaCodigo) {
      var nuevoCodigo = "";
      do {
        var randNum = Math.floor(1000 + Math.random() * 9000);
        nuevoCodigo = "121-CENA-" + randNum;
      } while (codigosExistentes[nuevoCodigo]);

      codigosExistentes[nuevoCodigo] = true;
      sheet.getRange(r + 1, 3).setValue(nuevoCodigo);
      asignados++;
    }
  }

  SpreadsheetApp.flush();

  ui.alert(
    "Códigos Internos Asignados",
    "Se revisaron todas las filas de la hoja \"" + sheet.getName() + "\".\n\n" +
    "• Nuevos códigos únicos asignados: " + asignados + "\n\n" +
    "Ahora todos los participantes tienen su código asignado en la Columna C (121-CENA-XXXX) para reportar su pago sin problemas.",
    ui.ButtonSet.OK
  );
}

/**
 * Envía un correo de prueba del Recordatorio de Pago directamente a kevito.valdez@gmail.com
 */
function probarCorreoRecordatorioPago() {
  var adminEmail = "kevito.valdez@gmail.com";
  try {
    enviarCorreoRecordatorioPago({
      email: adminEmail,
      firstName: "Kevin (Prueba Pago)",
      lastName: "Valdez",
      ticketCode: "121-CENA-7777"
    });
    
    SpreadsheetApp.getUi().alert("✅ Correo de prueba de Recordatorio de Pago enviado con éxito a:\n" + adminEmail);
  } catch (e) {
    SpreadsheetApp.getUi().alert("Error al enviar correo de prueba: " + e.toString());
  }
}

/**
 * Envía el recordatorio masivo de pago a todos los inscritos pendientes antes del 30 de noviembre.
 * - Verifica cuota diaria disponible con MailApp.getRemainingDailyQuota().
 * - Solicita confirmación previa mediante ventana modal.
 * - Filtra a quienes tengan email válido, no figuren como pagados y no hayan recibido ya este recordatorio.
 */
function enviarRecordatorioMasivoPago() {
  var ui = SpreadsheetApp.getUi();
  var cuota = MailApp.getRemainingDailyQuota();
  
  if (cuota <= 0) {
    ui.alert("Cuota Agotada", "Has alcanzado el límite diario de correos de Google. Espera a que se reinicie tu cuota en 24 horas.", ui.ButtonSet.OK);
    return;
  }
  
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Compartir de Jóvenes") || 
              SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Cena de Jóvenes") || 
              SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Conferencia") || 
              SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
              
  if (!sheet) {
    ui.alert("Error", "No se encontró la hoja de registros del Compartir de Jóvenes.", ui.ButtonSet.OK);
    return;
  }
  
  var cols = asegurarColumnasSeguimientoPago(sheet);
  var data = sheet.getDataRange().getValues();
  
  var pendientes = [];
  
  for (var i = 1; i < data.length; i++) {
    var ticketCode = data[i][2] ? String(data[i][2]).trim() : "";
    var firstName = data[i][3] ? String(data[i][3]).trim() : "";
    var lastName = data[i][4] ? String(data[i][4]).trim() : "";
    var email = data[i][5] ? String(data[i][5]).trim() : "";
    var phone = data[i][6] ? String(data[i][6]).trim() : "";
    var valorPagoValidado = (cols.colPagoValidado > 0 && data[i][cols.colPagoValidado - 1]) 
      ? String(data[i][cols.colPagoValidado - 1]).trim().toUpperCase() : "";
    var estadoPago = data[i][cols.colEstadoPago - 1] ? String(data[i][cols.colEstadoPago - 1]).trim() : "";
    var recordatorioEnviado = data[i][cols.colRecordatorioEnvio - 1] ? String(data[i][cols.colRecordatorioEnvio - 1]).trim() : "";
    
    // 1. Validar correo electrónico
    if (!email || email.indexOf("@") === -1) continue;
    
    // 2. Verificar si ya está marcado como pagado/validado por los administradores o si ya reportó su pago
    var estadoPagoUpper = estadoPago.toUpperCase();
    var yaPagado = valorPagoValidado === "SI" || 
                   valorPagoValidado === "SÍ" || 
                   valorPagoValidado.indexOf("PAGADO") !== -1 || 
                   valorPagoValidado.indexOf("VALIDADO") !== -1 || 
                   valorPagoValidado.indexOf("CONFIRMADO") !== -1 ||
                   estadoPagoUpper.indexOf("PAGADO") !== -1 || 
                   estadoPagoUpper.indexOf("VALIDADO") !== -1 || 
                   estadoPagoUpper.indexOf("CONFIRMADO") !== -1 ||
                   estadoPagoUpper.indexOf("COMPLETO") !== -1 ||
                   estadoPagoUpper.indexOf("REPORTADO") !== -1;
    if (yaPagado) continue;
    
    // 3. Verificar si ya se le envió este recordatorio de pago
    var yaEnviado = recordatorioEnviado !== "" && recordatorioEnviado.toUpperCase().indexOf("ENVIADO") !== -1;
    if (yaEnviado) continue;
    
    // Si no tiene código de boleto o es un placeholder genérico, generamos uno único
    var finalCode = ticketCode;
    var necesitaActualizarCodigo = false;
    if (!finalCode || finalCode === "" || finalCode === "REGISTRO-CENA") {
      var rand = Math.floor(1000 + Math.random() * 9000);
      finalCode = "121-CENA-" + rand;
      necesitaActualizarCodigo = true;
    }
    
    pendientes.push({
      rowIndex: i + 1,
      ticketCode: finalCode,
      necesitaActualizarCodigo: necesitaActualizarCodigo,
      firstName: firstName || "Joven",
      lastName: lastName,
      email: email,
      phone: phone
    });
  }
  
  if (pendientes.length === 0) {
    ui.alert(
      "Todo al día",
      "No hay participantes pendientes de recordatorio de pago en \"" + sheet.getName() + "\".\n\n" +
      "Todos los registrados tienen su pago validado, ya recibieron el recordatorio o no tienen correo válido.",
      ui.ButtonSet.OK
    );
    return;
  }
  
  var confirmMsg = "📢 RECORDATORIO MASIVO DE PAGO (Fecha límite: Antes del 30 de Noviembre)\n\n" +
                   "• Participantes pendientes a notificar: " + pendientes.length + "\n" +
                   "• Cuota de correos disponibles hoy: " + cuota + "\n" +
                   "• Hoja seleccionada: \"" + sheet.getName() + "\"\n\n" +
                   "A cada uno se le enviará un correo cordial recordando la fecha límite, con las cuentas bancarias y un botón destacado para reportar su pago si ya lo realizaron.\n\n" +
                   "¿Deseas iniciar el envío ahora?";
                   
  var confirm = ui.alert("Confirmación de Envío Masivo", confirmMsg, ui.ButtonSet.YES_NO);
  if (confirm !== ui.Button.YES) return;
  
  var enviados = 0;
  var errores = 0;
  
  for (var p = 0; p < pendientes.length; p++) {
    // Detener el envío limpiamente si se alcanza el límite de la cuota diaria
    if (MailApp.getRemainingDailyQuota() <= 2) {
      console.warn("Límite de cuota diaria alcanzado (<= 2). Deteniendo envío masivo para resguardar la cuenta.");
      break;
    }

    var item = pendientes[p];
    try {
      enviarCorreoRecordatorioPago({
        email: item.email,
        firstName: item.firstName,
        lastName: item.lastName,
        ticketCode: item.ticketCode
      });
      
      var nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "dd/MM/yyyy hh:mm a");
      sheet.getRange(item.rowIndex, cols.colRecordatorioEnvio).setValue("Enviado (" + nowStr + ")");
      
      if (item.necesitaActualizarCodigo) {
        sheet.getRange(item.rowIndex, 3).setValue(item.ticketCode);
      }
      
      enviados++;
      Utilities.sleep(150); // Pausa prudente para respetar cuota
    } catch (e) {
      errores++;
      console.error("Error enviando recordatorio a " + item.email + ": " + e.toString());
    }
  }
  
  SpreadsheetApp.flush();
  
  ui.alert(
    "Envío Masivo Completado",
    "Resumen del proceso:\n\n" +
    "• Correos enviados con éxito: " + enviados + "\n" +
    "• Errores: " + errores + "\n" +
    "• Cuota restante hoy: " + MailApp.getRemainingDailyQuota(),
    ui.ButtonSet.OK
  );
}

/**
 * Plantilla HTML de Correo para el Recordatorio de Pago.
 * Tono cercano, claro y cordial con fecha límite antes del 30 de noviembre.
 * Incluye cuentas bancarias de ICC y botón destacado para notificar pago realizado:
 * https://ministeriodejovenesicc.netlify.app/reportar-pago?code=${ticketCode}
 */
function enviarCorreoRecordatorioPago(data) {
  var email = data.email;
  var firstName = data.firstName || "Joven";
  var lastName = data.lastName || "";
  var fullName = (firstName + " " + lastName).trim();
  var ticketCode = data.ticketCode || "121-CENA-0000";
  
  var subject = "🔔 Recordatorio Importante: Pago de Inscripción - Compartir de Jóvenes 2026 (Christmas x Grace)";
  var reportPaymentUrl = "https://ministeriodejovenesicc.netlify.app/reportar-pago?code=" + encodeURIComponent(ticketCode);
  var flyerUrl = "https://ministeriodejovenesicc.netlify.app/cena-jovenes-2026.jpeg";
  var copiarDatosUrl = "https://ministeriodejovenesicc.netlify.app/registro?event=cena&copy=datos";
  
  var mailtoSubject = encodeURIComponent("Comprobante de Pago - Compartir de Jóvenes 2026 - " + fullName + " (" + ticketCode + ")");
  var mailtoBody = encodeURIComponent(
    "Hola, bendiciones.\n\nAdjunto mi comprobante de pago para el Compartir de Jóvenes 2026 (\"Christmas x Grace\" - RD$ 350 p/p).\n\n• Participante: " + fullName + "\n• Código de Boleto: " + ticketCode + "\n• Monto: RD$ 350\n\n¡Muchas gracias!"
  );
  var mailtoPagoUrl = "mailto:secretaria@convertidosacristo.org?subject=" + mailtoSubject + "&body=" + mailtoBody;

  var htmlBody = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
    </head>
    <body style="background-color: #07140d; color: #ffffff; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
      <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #07140d; padding: 36px 16px;">
        <tr>
          <td align="center">
            <table width="100%" max-width="540" border="0" cellspacing="0" cellpadding="0" style="max-width: 540px; background-color: #0d2116; border: 1px solid #1f4731; border-radius: 16px; padding: 28px; text-align: left;">
              
              <!-- Encabezado -->
              <tr>
                <td align="center" style="padding-bottom: 20px; border-bottom: 1px solid #1f4731;">
                  <div style="color: #86efac; font-size: 11px; text-transform: uppercase; letter-spacing: 2px; margin-bottom: 6px; font-weight: 700;">
                    Siervos x Jotapece · Jóvenes ICC
                  </div>
                  <div style="font-size: 24px; font-weight: 900; color: #ef4444; letter-spacing: -0.5px;">
                    CHRISTMAS x GRACE
                  </div>
                  <div style="color: #d1fae5; font-size: 13px; margin-top: 4px; font-weight: 600;">
                    Compartir de Jóvenes 2026 &mdash; Recordatorio de Pago
                  </div>
                </td>
              </tr>

              <!-- Flyer Oficial -->
              <tr>
                <td align="center" style="padding-top: 20px;">
                  <img src="${flyerUrl}" alt="Compartir de Jóvenes 2026" style="width: 100%; max-width: 100%; height: auto; border-radius: 12px; border: 1px solid #1f4731; display: block;" />
                </td>
              </tr>

              <!-- Mensaje Personalizado y Cercano -->
              <tr>
                <td style="font-size: 15px; color: #e5e7eb; line-height: 1.6; padding: 22px 0 16px 0;">
                  ¡Hola <strong>${firstName}</strong>! 👋 ¡Que Dios te bendiga mucho!<br><br>
                  Te escribimos con mucha alegría porque estamos a pocos días de celebrar juntos nuestro esperado <strong>Compartir de Jóvenes ICC 2026: "Christmas x Grace"</strong> este <strong>sábado 05 de diciembre a las 07:00 PM</strong>. 🎉<br><br>
                  Queremos recordarte de manera especial que la <strong>fecha límite de pago es antes del 30 de noviembre</strong>. Para garantizar la reserva de tu espacio, la logística del evento y el compartir, necesitamos que todos los cupos queden confirmados antes de esta fecha.
                </td>
              </tr>

              <!-- CAJA DESTACADA: SI YA REALIZASTE TU PAGO -->
              <tr>
                <td style="padding: 10px 0 22px 0;">
                  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #122c1e; border: 2px solid #22c55e; border-radius: 14px; padding: 22px; text-align: center;">
                    <tr>
                      <td align="center">
                        <div style="color: #86efac; font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; font-weight: 800; margin-bottom: 6px;">
                          ✨ ¿YA REALIZASTE TU PAGO?
                        </div>
                        <div style="color: #ffffff; font-size: 17px; font-weight: 900; margin-bottom: 8px;">
                          ¡Aún estamos validando comprobantes!
                        </div>
                        <div style="color: #d1fae5; font-size: 13px; line-height: 1.55; margin-bottom: 18px; max-width: 450px;">
                          Si ya hiciste tu transferencia o depósito y enviaste tu comprobante, <strong>puedes ignorar este cobro</strong>. Por favor, pulsa el botón de abajo para notificarnos en 1 solo clic y resguardar tu lugar mientras auditamos los comprobantes bancarios:
                        </div>
                        <a href="${reportPaymentUrl}" target="_blank" style="background-color: #16a34a; color: #ffffff; display: inline-block; padding: 15px 32px; font-weight: 900; border-radius: 50px; text-decoration: none; font-size: 15px; letter-spacing: 0.3px; box-shadow: 0 4px 16px rgba(22, 163, 74, 0.45);">
                          ✅ Ya realicé mi pago / Notificar aquí
                        </a>
                        <div style="color: #9ca3af; font-size: 11.5px; margin-top: 10px;">
                          Tu código de registro: <strong style="color: #fde047; font-family: monospace;">${ticketCode}</strong>
                        </div>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- Cuentas Bancarias Oficiales de ICC -->
              <tr>
                <td style="padding-top: 8px;">
                  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #141816; border: 1px dashed #ef4444; border-radius: 12px; padding: 20px;">
                    <tr>
                      <td style="font-size: 14px; font-weight: 800; color: #fca5a5; padding-bottom: 10px; text-transform: uppercase; letter-spacing: 0.5px;">
                        🏦 Cuentas Oficiales para Transferencia (RD$ 350 p/p)
                      </td>
                    </tr>
                    <tr>
                      <td style="font-size: 13px; color: #e5e7eb; line-height: 1.6;">
                        Si aún no has realizado tu pago, puedes depositar o transferir <strong>RD$ 350 por persona</strong> a cualquiera de las cuentas de la <strong>Iglesia de Convertidos a Cristo (ICC)</strong>:<br><br>

                        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 12px;">
                          <tr>
                            <td style="background-color: #0b1610; border: 1px solid #264a36; border-radius: 8px; padding: 10px 12px;">
                              <div style="font-size: 11px; color: #9ca3af;">Banreservas (Cuenta Corriente)</div>
                              <div style="font-size: 16px; font-weight: 800; color: #fde047; font-family: monospace;">0102401330</div>
                            </td>
                          </tr>
                          <tr><td style="height: 8px;"></td></tr>
                          <tr>
                            <td style="background-color: #0b1610; border: 1px solid #264a36; border-radius: 8px; padding: 10px 12px;">
                              <div style="font-size: 11px; color: #9ca3af;">Banco Popular (Cuenta Corriente RD$)</div>
                              <div style="font-size: 16px; font-weight: 800; color: #fde047; font-family: monospace;">805943297</div>
                            </td>
                          </tr>
                          <tr><td style="height: 8px;"></td></tr>
                          <tr>
                            <td style="background-color: #0b1610; border: 1px solid #264a36; border-radius: 8px; padding: 10px 12px;">
                              <div style="font-size: 11px; color: #9ca3af;">RNC ICC (Iglesia de Convertidos a Cristo)</div>
                              <div style="font-size: 15px; font-weight: 800; color: #fde047; font-family: monospace;">424-00200-2</div>
                            </td>
                          </tr>
                          <tr><td style="height: 8px;"></td></tr>
                          <tr>
                            <td style="background-color: #0b1610; border: 1px solid #264a36; border-radius: 8px; padding: 10px 12px;">
                              <div style="font-size: 11px; color: #9ca3af;">Correo para enviar comprobante de pago</div>
                              <div style="font-size: 14px; font-weight: 800; color: #86efac; font-family: monospace;">secretaria@convertidosacristo.org</div>
                            </td>
                          </tr>
                        </table>

                        <span style="font-size: 12px; color: #a7f3d0; display: block; margin-bottom: 14px;">
                          💡 <em>Concepto de transferencia: <strong>"Compartir Jóvenes - ${fullName} - ${ticketCode}"</strong></em>
                        </span>

                        <table width="100%" border="0" cellspacing="0" cellpadding="0">
                          <tr>
                            <td align="center" style="padding-bottom: 10px;">
                              <a href="${copiarDatosUrl}" target="_blank" style="background-color: #eab308; color: #000000; display: block; padding: 12px 18px; font-weight: 800; border-radius: 10px; text-decoration: none; font-size: 13px; text-align: center;">
                                📋 Copiar Cuentas y RNC en la Web
                              </a>
                            </td>
                          </tr>
                          <tr>
                            <td align="center">
                              <a href="${mailtoPagoUrl}" style="background-color: #16a34a; color: #ffffff; display: block; padding: 12px 18px; font-weight: 800; border-radius: 10px; text-decoration: none; font-size: 13px; text-align: center;">
                                📧 Enviar Comprobante por Correo
                              </a>
                            </td>
                          </tr>
                        </table>

                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- Pie de página -->
              <tr>
                <td style="padding-top: 24px; font-size: 12px; color: #86efac; line-height: 1.5; border-top: 1px solid #1f4731; margin-top: 24px;">
                  ⚠️ <strong>Recuerda:</strong> Completar tu pago antes del 30 de noviembre asegura tu plato y asistencia.<br><br>
                  Cualquier consulta, escríbenos a Instagram: <a href="https://www.instagram.com/onetwentyoneicc" target="_blank" style="color: #ffffff; text-decoration: underline;">@onetwentyoneicc</a> o <a href="https://www.instagram.com/jovenes_icc" target="_blank" style="color: #ffffff; text-decoration: underline;">@jovenes_icc</a>.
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
    htmlBody: htmlBody
  });
}

/**
 * =========================================================================================================
 * 9. ENVÍO MASIVO DE DETALLES Y TEMÁTICA: COMPARTIR DE JÓVENES ICC 2026 ("CHRISTMAS X GRACE")
 * =========================================================================================================
 * Datos reales extraídos del proyecto (Activities.jsx, Registration.jsx, InstagramHighlights.jsx, Home.jsx):
 * - Evento: Compartir de Jóvenes ICC 2026: "Christmas x Grace" (Siervos x Jotapece)
 * - Temática: Pijamas ("¡Tu pijama favorita!" — modesta y con pudor; alternativa: jean y abrigo)
 * - Fecha: Sábado 05 de Diciembre, 2026
 * - Horario: 07:00 PM (7:00 PM - 10:30 PM)
 * - Lugar: Salón Principal ICC — Iglesia De Convertidos a Cristo (C/ Dr. Núñez Domínguez #30, Ensanche La Julia, Santo Domingo)
 * - Pestaña en Sheets: "Compartir de Jóvenes" (con respaldo automático a "Cena de Jóvenes")
 * - Columna de control anti-duplicados: "Aviso Compartir Enviado" (Columna O o siguiente columna libre)
 */
var CONFIG_COMPARTIR_JOVENES = {
  nombreEvento: "Compartir de Jóvenes ICC 2026",
  subtituloEvento: "Christmas x Grace · Siervos x Jotapece",
  tematicaTitulo: "👗 Código de Vestimenta: ¡Tu pijama favorita! — Es una Pijamada Real 🧸",
  fecha: "Sábado 05 de Diciembre, 2026",
  horario: "07:00 PM",
  lugar: "Salón Principal ICC — Iglesia De Convertidos a Cristo (ICC)",
  direccion: "C/ Dr. Núñez Domínguez #30, Ensanche La Julia, Santo Domingo",
  mapaUrl: "https://maps.app.goo.gl/Fu3FiZrv18pzMzdU6",
  flyerUrl: "https://ministeriodejovenesicc.netlify.app/cena-jovenes-2026.jpeg",
  vestimentaImgUrl: "https://ministeriodejovenesicc.netlify.app/compartir-vestimenta.png",
  queNoLlevarImgUrl: "https://ministeriodejovenesicc.netlify.app/compartir-que-no-llevar.png",
  costo: "RD$ 350 p/p",
  remitente: "Compartir de Jóvenes ICC",
  adminTestEmail: "kevito.valdez@gmail.com",
  hojasPosibles: ["Compartir de Jóvenes", "Cena de Jóvenes"],
  columnaControlNombre: "Aviso Compartir Enviado"
};

/**
 * Busca la hoja de registros del Compartir de Jóvenes (compatible con "Compartir de Jóvenes" y "Cena de Jóvenes").
 */
function obtenerHojaCompartirJovenes_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  for (var i = 0; i < CONFIG_COMPARTIR_JOVENES.hojasPosibles.length; i++) {
    var sheet = ss.getSheetByName(CONFIG_COMPARTIR_JOVENES.hojasPosibles[i]);
    if (sheet) return sheet;
  }
  return null;
}

/**
 * Detecta dinámicamente los índices de columnas de los registrados (Nombre, Apellido, Correo, Iglesia)
 * y asegura la existencia de la columna de control "Aviso Compartir Enviado" para evitar duplicados.
 */
function asegurarColumnaControlCompartir_(sheet) {
  // Asegurar primero las columnas estándar de seguimiento de pago (L, M, N)
  asegurarColumnasSeguimientoPago(sheet);

  var lastCol = Math.max(sheet.getLastColumn() || 1, 15);
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0] || [];

  var colNombre = 4;    // Columna D por defecto
  var colApellido = 5;  // Columna E por defecto
  var colCorreo = 6;    // Columna F por defecto
  var colIglesia = 8;   // Columna H por defecto
  var colControl = -1;

  var targetControlLower = CONFIG_COMPARTIR_JOVENES.columnaControlNombre.toLowerCase();

  for (var c = 0; c < headers.length; c++) {
    var h = String(headers[c] || "").trim().toLowerCase();
    if (h === "nombre") colNombre = c + 1;
    if (h === "apellido") colApellido = c + 1;
    if (h === "correo" || h === "email" || h === "correo electrónico") colCorreo = c + 1;
    if (h === "iglesia") colIglesia = c + 1;
    if (h === targetControlLower || h === "aviso compartir" || h === "correo compartir enviado") {
      colControl = c + 1;
    }
  }

  if (colControl === -1) {
    // Usar Columna O (15) si está libre; de lo contrario, la siguiente columna vacía
    var headerO = (headers.length >= 15) ? String(headers[14] || "").trim() : "";
    colControl = (headerO === "") ? 15 : (sheet.getLastColumn() + 1);

    var headerCell = sheet.getRange(1, colControl);
    headerCell.setValue(CONFIG_COMPARTIR_JOVENES.columnaControlNombre);
    headerCell.setFontWeight("bold");
    headerCell.setBackground("#fecdd3"); // Rosa navideño suave
    headerCell.setHorizontalAlignment("center");
    headerCell.setNote(
      "🎄 COLUMNA " + obtenerLetraColumna(colControl) + ": Control de Envío de Detalles y Temática del Compartir\n" +
      "• Tipo: Texto de Sistema (Generado automáticamente)\n" +
      "• Valores esperados: 'Enviado (dd/MM/yyyy hh:mm a)' o vacío\n" +
      "• Origen: Marca antispam que coloca 'enviarMasivoCompartirJovenes' para evitar envíos duplicados."
    );
  }

  return {
    colNombre: colNombre,
    colApellido: colApellido,
    colCorreo: colCorreo,
    colIglesia: colIglesia,
    colControl: colControl,
    letraControl: obtenerLetraColumna(colControl)
  };
}

/**
 * Envía un correo de prueba con los detalles y la temática del Compartir de Jóvenes 2026
 * ÚNICAMENTE a kevito.valdez@gmail.com para validar el diseño y la información antes del envío masivo.
 */
function probarCorreoCompartirJovenes() {
  var adminEmail = CONFIG_COMPARTIR_JOVENES.adminTestEmail;
  try {
    enviarCorreoCompartirJovenes({
      email: adminEmail,
      firstName: "Kevin (Prueba Compartir)",
      lastName: "Valdez",
      church: "Iglesia De Convertidos a Cristo"
    });

    SpreadsheetApp.getUi().alert(
      "✅ Prueba Enviada",
      "Se envió el correo de prueba del Compartir de Jóvenes (Detalles y Temática) únicamente a:\n" + adminEmail,
      SpreadsheetApp.getUi().ButtonSet.OK
    );
  } catch (e) {
    SpreadsheetApp.getUi().alert("Error al enviar prueba: " + e.toString());
  }
}

/**
 * Envía el correo masivo con todos los detalles, fecha, horario, lugar y temática (Pijamas)
 * del Compartir de Jóvenes 2026 ("Christmas x Grace") a todos los inscritos.
 * - Evita duplicados mediante la columna de control "Aviso Compartir Enviado" (Columna O).
 * - Verifica cuota diaria disponible antes y durante el bucle (MailApp.getRemainingDailyQuota()).
 */
function enviarMasivoCompartirJovenes() {
  var ui = SpreadsheetApp.getUi();
  var cuotaInicial = MailApp.getRemainingDailyQuota();

  if (cuotaInicial <= 2) {
    ui.alert(
      "Cuota Insuficiente",
      "Tu cuota diaria disponible de correos es muy baja (" + cuotaInicial + " restantes). Espera a que se reinicie tu cuota en 24 horas antes de realizar un envío masivo.",
      ui.ButtonSet.OK
    );
    return;
  }

  var sheet = obtenerHojaCompartirJovenes_();
  if (!sheet) {
    ui.alert(
      "Hoja no encontrada",
      "No se encontró la pestaña 'Compartir de Jóvenes' ni 'Cena de Jóvenes' en este documento.",
      ui.ButtonSet.OK
    );
    return;
  }

  var cols = asegurarColumnaControlCompartir_(sheet);
  var data = sheet.getDataRange().getValues();
  var pendientes = [];

  for (var i = 1; i < data.length; i++) {
    var firstName = data[i][cols.colNombre - 1] ? String(data[i][cols.colNombre - 1]).trim() : "";
    var lastName = data[i][cols.colApellido - 1] ? String(data[i][cols.colApellido - 1]).trim() : "";
    var email = data[i][cols.colCorreo - 1] ? String(data[i][cols.colCorreo - 1]).trim() : "";
    var church = data[i][cols.colIglesia - 1] ? String(data[i][cols.colIglesia - 1]).trim() : "Iglesia De Convertidos a Cristo";
    var estadoControl = data[i][cols.colControl - 1] ? String(data[i][cols.colControl - 1]).trim() : "";

    // 1. Validar correo electrónico
    if (!email || email.indexOf("@") === -1) continue;

    // 2. Evitar envíos duplicados usando la columna de control
    if (estadoControl !== "" && estadoControl.toUpperCase().indexOf("ENVIADO") !== -1) continue;

    pendientes.push({
      rowIndex: i + 1,
      firstName: firstName || "Joven",
      lastName: lastName,
      email: email,
      church: church
    });
  }

  if (pendientes.length === 0) {
    ui.alert(
      "Todo al día",
      "No hay registrados pendientes por notificar en la pestaña \"" + sheet.getName() + "\".\n\n" +
      "Todos los participantes con correo válido ya tienen marca de envío en la Columna " + cols.letraControl + " (" + CONFIG_COMPARTIR_JOVENES.columnaControlNombre + ").",
      ui.ButtonSet.OK
    );
    return;
  }

  var confirmMsg = "🎄 ENVÍO MASIVO — " + CONFIG_COMPARTIR_JOVENES.nombreEvento.toUpperCase() + "\n\n" +
                   "• Pestaña: \"" + sheet.getName() + "\"\n" +
                   "• Columna de control: " + cols.letraControl + " (" + CONFIG_COMPARTIR_JOVENES.columnaControlNombre + ")\n" +
                   "• Fecha y Hora: " + CONFIG_COMPARTIR_JOVENES.fecha + " · " + CONFIG_COMPARTIR_JOVENES.horario + "\n" +
                   "• Lugar: " + CONFIG_COMPARTIR_JOVENES.lugar + "\n" +
                   "• Temática: " + CONFIG_COMPARTIR_JOVENES.tematicaTitulo + "\n\n" +
                   "• Destinatarios pendientes: " + pendientes.length + "\n" +
                   "• Cuota de correos disponibles hoy: " + cuotaInicial + "\n\n" +
                   "¿Deseas iniciar el envío masivo ahora?";

  var confirm = ui.alert("Confirmación de Envío Masivo", confirmMsg, ui.ButtonSet.YES_NO);
  if (confirm !== ui.Button.YES) return;

  var enviados = 0;
  var errores = 0;
  var detenidoPorCuota = false;
  var timezone = Session.getScriptTimeZone();

  for (var p = 0; p < pendientes.length; p++) {
    // Protección estricta de cuota diaria dentro del bucle
    if (MailApp.getRemainingDailyQuota() <= 2) {
      detenidoPorCuota = true;
      console.warn("Cuota diaria alcanzada (<= 2). Deteniendo enviarMasivoCompartirJovenes limpiamente.");
      break;
    }

    var item = pendientes[p];
    try {
      enviarCorreoCompartirJovenes({
        email: item.email,
        firstName: item.firstName,
        lastName: item.lastName,
        church: item.church
      });

      var nowStr = Utilities.formatDate(new Date(), timezone, "dd/MM/yyyy hh:mm a");
      sheet.getRange(item.rowIndex, cols.colControl).setValue("Enviado (" + nowStr + ")");
      enviados++;
      Utilities.sleep(150);
    } catch (e) {
      errores++;
      console.error("Error enviando correo de Compartir de Jóvenes a " + item.email + ": " + e.toString());
    }
  }

  SpreadsheetApp.flush();

  var resumen = "Resumen del envío masivo (" + CONFIG_COMPARTIR_JOVENES.nombreEvento + "):\n\n" +
                "• Correos enviados con éxito: " + enviados + "\n" +
                "• Errores: " + errores + "\n" +
                "• Columna actualizada: " + cols.letraControl + " (" + CONFIG_COMPARTIR_JOVENES.columnaControlNombre + ")\n" +
                "• Cuota restante hoy: " + MailApp.getRemainingDailyQuota();

  if (detenidoPorCuota) {
    resumen += "\n\n⚠️ El proceso se detuvo automáticamente al alcanzar el margen de seguridad de la cuota diaria. Puedes volver a ejecutarlo mañana y continuará solo con los faltantes.";
  }

  ui.alert("Envío Masivo Completado", resumen, ui.ButtonSet.OK);
}

/**
 * Plantilla HTML de correo para el Compartir de Jóvenes ICC 2026 ("Christmas x Grace").
 * Incluye fecha, horario, lugar con Google Maps y todas las pautas de la temática de Pijamas.
 */
function enviarCorreoCompartirJovenes(data) {
  var email = data.email;
  var firstName = data.firstName || "Joven";
  var lastName = data.lastName || "";
  var fullName = (firstName + " " + lastName).trim();
  var cfg = CONFIG_COMPARTIR_JOVENES;

  var subject = "🎄 ¡Ya casi nos vemos! Detalles y Temática - " + cfg.nombreEvento + " (Christmas x Grace)";

  var htmlBody = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
    </head>
    <body style="background-color: #07140d; color: #ffffff; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
      <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #07140d; padding: 36px 16px;">
        <tr>
          <td align="center">
            <table width="100%" max-width="540" border="0" cellspacing="0" cellpadding="0" style="max-width: 540px; background-color: #0d2116; border: 1px solid #1f4731; border-radius: 16px; padding: 28px; text-align: left;">

              <!-- Encabezado -->
              <tr>
                <td align="center" style="padding-bottom: 20px; border-bottom: 1px solid #1f4731;">
                  <div style="color: #86efac; font-size: 11px; text-transform: uppercase; letter-spacing: 2px; margin-bottom: 6px; font-weight: 700;">
                    Siervos x Jotapece · Jóvenes ICC
                  </div>
                  <div style="font-size: 26px; font-weight: 900; color: #ef4444; letter-spacing: -0.5px;">
                    CHRISTMAS x GRACE
                  </div>
                  <div style="color: #d1fae5; font-size: 13px; margin-top: 4px; font-weight: 600;">
                    ${cfg.nombreEvento} &mdash; Detalles y Temática
                  </div>
                </td>
              </tr>

              <!-- Flyer Oficial -->
              <tr>
                <td align="center" style="padding-top: 20px;">
                  <img src="${cfg.flyerUrl}" alt="${cfg.nombreEvento} - Christmas x Grace" style="width: 100%; max-width: 100%; height: auto; border-radius: 12px; border: 1px solid #1f4731; display: block;" />
                </td>
              </tr>

              <!-- Saludo y Mensaje Principal -->
              <tr>
                <td style="font-size: 15px; color: #e5e7eb; line-height: 1.65; padding: 22px 0 16px 0;">
                  ¡Hola <strong>${firstName}</strong>! 👋 ¡Que Dios te bendiga mucho!<br><br>
                  ¡Falta muy poco para disfrutar juntos nuestro esperado <strong>${cfg.nombreEvento}: "Christmas x Grace"</strong>! 🎉 Será un tiempo especial de comunión, tiempo compartido, dinámicas y agradecimiento al Señor por este año.<br><br>
                  Te compartimos el resumen oficial con la <strong>fecha, horario, lugar y la temática</strong> para que vengas listo(a):
                </td>
              </tr>

              <!-- Tarjeta de Datos Logísticos -->
              <tr>
                <td>
                  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #122c1e; border: 1px solid #235338; border-radius: 12px; padding: 20px;">
                    <tr>
                      <td style="font-size: 11px; color: #86efac; text-transform: uppercase; letter-spacing: 1px; padding-bottom: 2px;">Participante</td>
                    </tr>
                    <tr>
                      <td style="font-size: 16px; font-weight: bold; color: #ffffff; padding-bottom: 12px;">${fullName}</td>
                    </tr>
                    <tr>
                      <td style="font-size: 11px; color: #86efac; text-transform: uppercase; letter-spacing: 1px; padding-bottom: 2px;">Fecha y Horario</td>
                    </tr>
                    <tr>
                      <td style="font-size: 15px; color: #ffffff; font-weight: 700; padding-bottom: 12px;">📅 ${cfg.fecha} &mdash; ⏰ ${cfg.horario}</td>
                    </tr>
                    <tr>
                      <td style="font-size: 11px; color: #86efac; text-transform: uppercase; letter-spacing: 1px; padding-bottom: 2px;">Lugar y Dirección</td>
                    </tr>
                    <tr>
                      <td style="font-size: 13.5px; color: #ffffff; line-height: 1.5; padding-bottom: 12px;">
                        <strong>${cfg.lugar}</strong><br>
                        ${cfg.direccion}
                        <div style="margin-top: 10px;">
                          <a href="${cfg.mapaUrl}" target="_blank" style="background-color: #1f4731; border: 1px solid #34d399; color: #a7f3d0; display: inline-block; padding: 8px 16px; font-weight: 700; border-radius: 50px; text-decoration: none; font-size: 12px;">
                            📍 Ver Ubicación en Google Maps
                          </a>
                        </div>
                      </td>
                    </tr>
                    <tr>
                      <td style="font-size: 11px; color: #86efac; text-transform: uppercase; letter-spacing: 1px; padding-bottom: 2px;">Acceso</td>
                    </tr>
                    <tr>
                      <td style="font-size: 13px; color: #d1fae5; line-height: 1.5;">
                        ✅ <strong>No necesitas boleto físico ni código QR</strong>; tu nombre ya se encuentra en nuestra lista oficial de registro.
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- Caja Destacada: Temática y Código de Vestimenta (Alineada a las imágenes oficiales) -->
              <tr>
                <td style="padding-top: 16px;">
                  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #1a170b; border: 1px solid #eab308; border-radius: 12px; padding: 20px;">
                    <tr>
                      <td style="font-size: 15px; font-weight: 800; color: #fde047; padding-bottom: 10px;">
                        ${cfg.tematicaTitulo}
                      </td>
                    </tr>
                    <tr>
                      <td style="font-size: 13.5px; color: #f3f4f6; line-height: 1.65; padding-bottom: 14px;">
                        ¡<strong>Es una Pijamada Real</strong>! Para mantener un ambiente súper cómodo, familiar y respetuoso, te pedimos que tu pijama sea <strong>completamente modesta y con pudor</strong> (pantalones largos o tipo pants y camisetas holgadas).
                      </td>
                    </tr>
                    <!-- Imagen 1: Código de Vestimenta -->
                    <tr>
                      <td align="center" style="padding-bottom: 16px;">
                        <img src="${cfg.vestimentaImgUrl}" alt="Código de Vestimenta - ¡Tu pijama favorita! Es una Pijamada Real" style="width: 100%; max-width: 100%; height: auto; border-radius: 10px; border: 1px solid #235338; display: block;" />
                      </td>
                    </tr>
                    <tr>
                      <td style="font-size: 13.5px; color: #f3f4f6; line-height: 1.65; padding-bottom: 14px;">
                        <strong style="color: #fca5a5; font-size: 14px;">🚫 QUÉ NO SE DEBE LLEVAR:</strong><br>
                        • <strong>NO</strong> ninguna clase de short.<br>
                        • <strong>NO</strong> transparencias ni encajes reveladores.<br>
                        • <strong>NO</strong> escotes pronunciados ni blusas de tirantes finos.<br>
                        • <strong>NO</strong> ropa muy ceñida o ajustada (leggings sin cubrir, crop tops).<br>
                        • <strong>NO</strong> batas cortas o prendas tipo lencería.<br><br>
                        <strong style="color: #fca5a5;">¿No tienes pijama?</strong> ¡No te preocupes! Puedes asistir en <strong>jean y abrigo</strong>. 🧸
                      </td>
                    </tr>
                    <!-- Imagen 2: Qué no se debe llevar -->
                    <tr>
                      <td align="center">
                        <img src="${cfg.queNoLlevarImgUrl}" alt="Qué no se debe llevar - La Pijamada Real" style="width: 100%; max-width: 100%; height: auto; border-radius: 10px; border: 1px solid #235338; display: block;" />
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- Pie de página -->
              <tr>
                <td style="padding-top: 22px; font-size: 12px; color: #86efac; line-height: 1.5; border-top: 1px solid #1f4731;">
                  ¡Te esperamos con mucha alegría! Si tienes alguna pregunta, escríbenos por Instagram a <a href="https://www.instagram.com/onetwentyoneicc" target="_blank" style="color: #ffffff; text-decoration: underline;">@onetwentyoneicc</a> o <a href="https://www.instagram.com/jovenes_icc" target="_blank" style="color: #ffffff; text-decoration: underline;">@jovenes_icc</a>.
                </td>
              </tr>

            </table>
            <table width="100%" max-width="540" border="0" cellspacing="0" cellpadding="0" style="max-width: 540px; text-align: center; margin-top: 18px;">
              <tr>
                <td style="font-size: 10px; color: #6b7280; line-height: 1.4;">
                  Ministerio de Jóvenes — Iglesia De Convertidos a Cristo (ICC)<br>
                  © 2026 Iglesia De Convertidos a Cristo. Todos los derechos reservados.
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
    name: cfg.remitente
  });
}
