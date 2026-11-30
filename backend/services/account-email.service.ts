import { createHash, randomBytes } from "node:crypto";
import { col, fn, Op, where } from "sequelize";

import database from "../config/database.js";
import AccountEmailToken, {
  type AccountEmailPurpose,
} from "../models/account-email-token.js";
import User from "../models/user.js";
import { getResendConfig, sendEmail } from "./resend-email.service.js";

const RESEND_INTERVAL_MS = 60_000;
const emailActions = {
  verify: {
    durationMs: 24 * 60 * 60_000,
    path: "/verify-email",
    subject: "Confirmá tu correo en TorneX",
    instruction: "Usá este enlace para confirmar tu cuenta. Vence en 24 horas.",
  },
  reset: {
    durationMs: 30 * 60_000,
    path: "/reset-password",
    subject: "Restablecé tu contraseña de TorneX",
    instruction:
      "Usá este enlace para elegir una contraseña nueva. Vence en 30 minutos.",
  },
};

export function emailMatches(email: string) {
  return where(fn("lower", col("email")), email);
}

export function getAccountEmailConfig() {
  const resend = getResendConfig();
  const appUrl = process.env.APP_PUBLIC_URL?.trim();
  if (!resend || !appUrl) return null;
  try {
    const url = new URL(appUrl);
    const localHttp =
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname);
    if (
      (url.protocol !== "https:" && !localHttp) ||
      url.username ||
      url.password
    )
      return null;
    return { resend, origin: url.origin };
  } catch {
    return null;
  }
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function sendAccountEmail(
  userId: number,
  purpose: AccountEmailPurpose,
  config: NonNullable<ReturnType<typeof getAccountEmailConfig>>,
) {
  const action = emailActions[purpose];
  const token = randomBytes(32).toString("base64url");
  const user = await database.transaction(async (transaction) => {
    const account = await User.findByPk(userId, { transaction, lock: true });
    if (!account || (purpose === "verify" && !account.emailVerificationPending))
      return null;

    const where = { userId, purpose };
    const activeToken = await AccountEmailToken.findOne({ where, transaction });
    const now = Date.now();
    if (
      activeToken?.email === account.email &&
      now - activeToken.issuedAt.getTime() < RESEND_INTERVAL_MS
    )
      return null;

    await AccountEmailToken.upsert(
      {
        ...where,
        email: account.email,
        tokenHash: hashToken(token),
        issuedAt: new Date(now),
        expiresAt: new Date(now + action.durationMs),
      },
      { transaction },
    );
    return account;
  });
  if (!user) return;

  const link = new URL(action.path, config.origin);
  link.hash = new URLSearchParams({ token }).toString();
  await sendEmail(
    {
      email: user.email,
      subject: action.subject,
      text: [
        `Hola, ${user.nombre}.`,
        action.instruction,
        link.href,
        "Si no solicitaste este correo, podés ignorarlo.",
      ].join("\n\n"),
    },
    config.resend,
  );
}

export async function consumeAccountEmailToken(
  purpose: AccountEmailPurpose,
  token: string,
  password: string,
) {
  const tokenHash = hashToken(token);
  const candidate = await AccountEmailToken.findOne({
    where: { purpose, tokenHash },
  });
  if (!candidate) return false;

  const { userId } = candidate;
  return database.transaction(async (transaction) => {
    const user = await User.findByPk(userId, { transaction, lock: true });
    if (!user) return false;

    const where = {
      userId,
      purpose,
      tokenHash,
      expiresAt: { [Op.gt]: new Date() },
    };
    const link = await AccountEmailToken.findOne({ where, transaction });
    if (!link || link.email !== user.email) return false;

    if (purpose === "verify") {
      if (
        !user.emailVerificationPending ||
        !(await user.validPassword(password))
      )
        return false;
      await user.update({ emailVerificationPending: false }, { transaction });
      await link.destroy({ transaction });
    } else {
      await user.update(
        {
          password,
          emailVerificationPending: false,
          sessionVersion: user.sessionVersion + 1,
        },
        { transaction },
      );
      await AccountEmailToken.destroy({ where: { userId }, transaction });
    }
    return true;
  });
}
