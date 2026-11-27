import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  CreditCard, 
  ShieldCheck, 
  ArrowLeft,
  Search
} from 'lucide-react';
import './ReportPayment.css';

const ReportPayment = () => {
  const [searchParams] = useSearchParams();
  const sheetUrl = import.meta.env.VITE_SHEETS_API_URL || '';

  const [ticketCode, setTicketCode] = useState('');
  const [isPrefilled, setIsPrefilled] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [attendeeData, setAttendeeData] = useState(null);
  const [searchMessage, setSearchMessage] = useState('');
  const [isPaymentConfirmed, setIsPaymentConfirmed] = useState(false);
  const [confirmedMessage, setConfirmedMessage] = useState('');

  // Submission state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [devMode, setDevMode] = useState(false);

  // Leer ?code=... de la URL al cargar
  useEffect(() => {
    const codeParam = searchParams.get('code');
    if (codeParam && codeParam.trim() !== '') {
      const cleanCode = codeParam.trim().toUpperCase();
      setTicketCode(cleanCode);
      setIsPrefilled(true);
      verifyCodeInBackend(cleanCode);
    }
  }, [searchParams]);

  // Verificar código en el backend para mostrar datos del asistente si existen
  const verifyCodeInBackend = async (codeToVerify) => {
    if (!codeToVerify) return;

    if (!sheetUrl || sheetUrl.trim() === '') {
      setDevMode(true);
      return;
    }

    setIsVerifying(true);
    setSearchMessage('');
    setIsPaymentConfirmed(false);
    setConfirmedMessage('');

    try {
      // Usar timestamp (_t) y no-store para evitar cualquier caché del navegador
      const cacheBuster = new Date().getTime();
      const response = await fetch(`${sheetUrl}?code=${encodeURIComponent(codeToVerify)}&_t=${cacheBuster}`, {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache'
        }
      });
      const result = await response.json();

      if (result.status === 'success') {
        setAttendeeData({
          firstName: result.firstName,
          lastName: result.lastName,
          email: result.email,
          phone: result.phone,
          event: result.event || 'Compartir de Jóvenes ICC 2026',
          pagoValidado: result.pagoValidado,
          paymentConfirmed: result.paymentConfirmed,
          paymentReportStatus: result.paymentReportStatus
        });

        // ÚNICAMENTE la confirmación en la columna dedicada de administración ("Pagó / Pago Validado") define si está validado
        const valPagoStr = String(result.pagoValidado || '').trim().toUpperCase();

        const yaValidado = result.paymentConfirmed === 'Si' || 
          valPagoStr === 'SI' || 
          valPagoStr === 'SÍ' || 
          valPagoStr === 'PAGADO' ||
          valPagoStr === 'VALIDADO' ||
          valPagoStr === 'CONFIRMADO' ||
          (valPagoStr !== '' && valPagoStr !== 'NO' && (
            valPagoStr.indexOf('PAGADO') !== -1 ||
            valPagoStr.indexOf('VALIDADO') !== -1 ||
            valPagoStr.indexOf('CONFIRMADO') !== -1
          ));

        if (yaValidado) {
          setIsPaymentConfirmed(true);
          setConfirmedMessage('¡Ya hemos validado tu pago! Hemos confirmado tu comprobante en la cuenta bancaria de la iglesia y tu cupo está 100% asegurado. No es necesario realizar ninguna acción adicional ni presionar el botón.');
        } else {
          setIsPaymentConfirmed(false);
          setConfirmedMessage('');
        }
      } else {
        setSearchMessage('Nota: Código no encontrado automáticamente, pero puedes marcar tu pago igualmente.');
        setIsPaymentConfirmed(false);
        setConfirmedMessage('');
      }
    } catch (err) {
      console.warn('Error consultando código en backend:', err);
      setIsPaymentConfirmed(false);
      setConfirmedMessage('');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleManualSearch = (e) => {
    e.preventDefault();
    if (!ticketCode.trim()) {
      setErrorMessage('Por favor, ingresa tu código de boleto o tu correo electrónico.');
      return;
    }
    setErrorMessage('');
    const inputClean = ticketCode.trim();
    verifyCodeInBackend(inputClean.indexOf('@') !== -1 ? inputClean.toLowerCase() : inputClean.toUpperCase());
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Si ya está validado, no permitir enviar ni duplicar
    if (isPaymentConfirmed) {
      return;
    }

    const inputClean = ticketCode.trim();
    if (!inputClean) {
      setErrorMessage('Por favor, indica tu código de boleto o correo electrónico.');
      return;
    }

    const cleanCode = inputClean.indexOf('@') !== -1 ? inputClean.toLowerCase() : inputClean.toUpperCase();

    setIsSubmitting(true);
    setErrorMessage('');

    // Modo simulación en local si no hay URL de backend configurada
    if (!sheetUrl || sheetUrl.trim() === '') {
      console.warn('VITE_SHEETS_API_URL no configurada. Simulando reporte en modo desarrollo.');
      setDevMode(true);
      setTimeout(() => {
        setIsSubmitting(false);
        setSubmitSuccess(true);
        setSuccessMessage('Tu reporte de pago ha sido registrado correctamente.');
      }, 1000);
      return;
    }

    try {
      const response = await fetch(sheetUrl, {
        method: 'POST',
        mode: 'cors',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8'
        },
        body: JSON.stringify({
          action: 'REPORT_PAYMENT',
          code: cleanCode
        })
      });

      const result = await response.json();

      if (result.status === 'success') {
        if (result.alreadyValidated) {
          setIsPaymentConfirmed(true);
          setConfirmedMessage(result.message || 'Tu pago ya se encuentra validado y confirmado por la administración.');
          return;
        }
        setSubmitSuccess(true);
        setSuccessMessage(result.message || 'Tu reporte de pago ha sido registrado correctamente.');
      } else {
        setErrorMessage(result.message || 'No se pudo procesar tu reporte. Intenta de nuevo.');
      }
    } catch (err) {
      console.error('Error enviando reporte de pago:', err);
      setErrorMessage('Error de conexión al enviar el reporte. Por favor, verifica tu internet e intenta nuevamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="report-payment-page">
      <div className="report-payment-container">
        
        {/* Cabecera Principal */}
        <div className="report-header text-center">
          <span className="report-badge">COMPARTIR DE JÓVENES ICC 2026 · CHRISTMAS X GRACE</span>
          <h1 className="report-title">Notificación de Pago Realizado</h1>
          <p className="report-subtitle">
            Estamos en proceso de revisión de los comprobantes bancarios recibidos en{' '}
            <a href="mailto:secretaria@convertidosacristo.org" className="link-highlight">
              secretaria@convertidosacristo.org
            </a>
            . Si ya realizaste tu transferencia o depósito y enviaste tu comprobante, notifícalo aquí en 1 solo clic para priorizar la validación de tu cupo antes del <strong>30 de noviembre</strong>.
          </p>
        </div>

        {/* Pantalla de Éxito / Confirmación */}
        {submitSuccess ? (
          <div className="report-card report-success-card animate-fade-in">
            <div className="report-icon-wrapper success-icon">
              <CheckCircle2 size={52} />
            </div>

            <h2 className="report-card-title success-text">¡Reporte Registrado con Éxito!</h2>
            
            <p className="report-success-description">
              Hemos registrado tu notificación para el boleto{' '}
              <strong className="code-highlight">{ticketCode}</strong>.
            </p>

            <div className="report-notice-box">
              <ShieldCheck size={26} className="notice-icon" />
              <div>
                <h4 className="notice-title">Tu cupo se encuentra resguardado</h4>
                <p className="notice-desc">
                  {successMessage || 'Nuestro equipo administrativo cotejará tu reporte con los estados de cuenta bancarios de la iglesia para validar formalmente tu cupo.'}
                </p>
              </div>
            </div>

            {attendeeData && (
              <div className="report-summary-box">
                <div className="summary-row">
                  <span className="summary-label">Participante:</span>
                  <span className="summary-val">{attendeeData.firstName} {attendeeData.lastName}</span>
                </div>
                <div className="summary-row">
                  <span className="summary-label">Código de Boleto:</span>
                  <span className="summary-val font-mono">{ticketCode}</span>
                </div>
              </div>
            )}

            <div className="report-actions">
              <Link to="/" className="btn-report-primary">
                Volver a la Página Principal
              </Link>
            </div>
          </div>
        ) : (
          /* Formulario Simplificado de 1 Clic */
          <div className="report-card animate-fade-in">
            
            {/* Banner con los datos del participante si ya fue identificado */}
            {attendeeData ? (
              <div className="attendee-banner">
                <div className="attendee-badge">Boleto Identificado</div>
                <div className="attendee-name">
                  {attendeeData.firstName} {attendeeData.lastName}
                </div>
                <div className="attendee-details">
                  <span>Código: <strong className="font-mono">{ticketCode}</strong></span>
                  {attendeeData.email && <span>• {attendeeData.email}</span>}
                </div>
              </div>
            ) : isVerifying ? (
              <div className="verifying-box">
                <RefreshCw className="spinner" size={18} />
                <span>Identificando tu código de boleto...</span>
              </div>
            ) : null}

            {/* Banner cuando el pago YA fue validado por administración */}
            {isPaymentConfirmed && (
              <div className="payment-already-validated-card animate-fade-in">
                <div className="validated-card-header">
                  <ShieldCheck size={28} className="validated-card-icon" />
                  <div>
                    <h3 className="validated-card-title">¡Ya hemos validado tu pago!</h3>
                    <p className="validated-card-subtitle">Tu comprobante bancario ya fue comprobado y registrado en el sistema.</p>
                  </div>
                </div>
                <div className="validated-card-body">
                  <p>
                    {confirmedMessage || 'Hemos verificado exitosamente tu depósito o transferencia. Tu cupo para el Compartir de Jóvenes 2026 está 100% confirmado y asegurado.'}
                  </p>
                  <div className="validated-badge-pill">
                    <CheckCircle2 size={16} />
                    <span>Estado: PAGO VALIDADO Y CONFIRMADO</span>
                  </div>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="report-form">
              
              {/* Campo de Código de Boleto o Correo */}
              <div className="form-group">
                <label className="form-label" htmlFor="ticketCode">
                  <CreditCard size={16} />
                  <span>Código de Boleto o Correo Electrónico</span>
                </label>
                <div className="input-with-action">
                  <input
                    id="ticketCode"
                    type="text"
                    value={ticketCode}
                    onChange={(e) => {
                      setTicketCode(e.target.value);
                      if (isPaymentConfirmed) {
                        setIsPaymentConfirmed(false);
                        setConfirmedMessage('');
                      }
                    }}
                    placeholder="Ej. 121-CENA-1234 o tu correo@gmail.com"
                    className="report-input font-mono"
                    required
                  />
                  {!isPrefilled && (
                    <button
                      type="button"
                      onClick={handleManualSearch}
                      className="btn-search-code"
                      title="Verificar registro"
                    >
                      <Search size={16} />
                      <span>Verificar</span>
                    </button>
                  )}
                </div>
                {searchMessage && <p className="field-hint text-warning">{searchMessage}</p>}
                <p className="field-hint">
                  Ingresa el código asignado a tu registro (ej: <code>121-CENA-XXXX</code>) o el correo con el que te inscribiste.
                </p>
              </div>

              {/* Mensaje de Error */}
              {errorMessage && (
                <div className="report-error-box">
                  <AlertCircle size={18} />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Único Botón Principal */}
              <div className="form-submit-wrapper">
                {isPaymentConfirmed ? (
                  <button
                    type="button"
                    disabled={true}
                    className="btn-submit-payment btn-already-validated"
                    title="Tu pago ya está validado, no es necesario pulsar este botón"
                  >
                    <CheckCircle2 size={20} />
                    <span>Pago ya Validado — No Requiere Acción</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="btn-submit-payment"
                  >
                    {isSubmitting ? (
                      <>
                        <RefreshCw className="spinner" size={20} />
                        <span>Registrando notificación...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={20} />
                        <span>Sí, ya realicé mi pago</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="form-footer-note">
                {isPaymentConfirmed ? (
                  <p className="note-validated">
                    🎉 ¡Todo listo! Tu pago ya fue cotejado por nuestro equipo administrativo. No necesitas hacer nada más.
                  </p>
                ) : (
                  <p>
                    Al hacer clic, marcas en el sistema que tu pago fue efectuado y que tu comprobante fue enviado al correo oficial de la iglesia.
                  </p>
                )}
              </div>

            </form>

            <div className="back-link-wrapper">
              <Link to="/" className="btn-back-home">
                <ArrowLeft size={16} />
                <span>Volver a la Página Principal</span>
              </Link>
            </div>

          </div>
        )}

      </div>
    </div>
  );
};

export default ReportPayment;
