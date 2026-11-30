const RESEND_EMAILS_URL = "https://api.resend.com/emails";
const EMAIL_TIMEOUT_MS = 3_000;

export async function sendWelcomeEmail({ nombre, email }) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim();
  if (!apiKey || !from) return;

  try {
    const result = await fetch(RESEND_EMAILS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject: "Te damos la bienvenida a TorneX",
        text: [
          `Hola, ${nombre}.`,
          "Tu cuenta en TorneX ya está creada. Iniciá sesión para inscribirte en torneos individuales, crear un equipo o pedir unirte a uno.",
          "El equipo de TorneX",
        ].join("\n\n"),
      }),
      signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    });
    await result.body?.cancel();
    if (!result.ok) {
      console.warn(
        `Resend rechazó el correo de bienvenida (HTTP ${result.status})`,
      );
    }
  } catch {
    console.warn("No se pudo enviar el correo de bienvenida con Resend");
  }
}
