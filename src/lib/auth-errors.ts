export function translateAuthError(
  error: { code?: string; message?: string } | null | undefined,
  fallback: string,
): string {
  if (!error) return fallback;

  const code = error.code?.toUpperCase() ?? "";
  const message = error.message?.toLowerCase() ?? "";

  if (
    code === "INVALID_EMAIL_OR_PASSWORD" ||
    message.includes("invalid email or password") ||
    message.includes("invalid credentials")
  ) {
    return "E-mail ou senha inválidos. Tente novamente.";
  }
  if (
    code === "USER_ALREADY_EXISTS" ||
    message.includes("user already exists") ||
    message.includes("already exists")
  ) {
    return "Já existe uma conta cadastrada com este e-mail.";
  }
  if (code === "USER_NOT_FOUND" || message.includes("user not found")) {
    return "Nenhuma conta encontrada com este e-mail.";
  }
  if (
    code === "EMAIL_NOT_VERIFIED" ||
    message.includes("email not verified")
  ) {
    return "E-mail ainda não verificado. Verifique sua caixa de entrada.";
  }
  if (
    code === "TOO_MANY_REQUESTS" ||
    message.includes("too many requests") ||
    message.includes("rate limit")
  ) {
    return "Muitas tentativas. Aguarde um momento e tente novamente.";
  }
  if (
    code === "ACCOUNT_NOT_FOUND" ||
    message.includes("account not found")
  ) {
    return "Conta não encontrada. Tente entrar com outro método.";
  }
  if (
    code === "INVALID_EMAIL" ||
    message.includes("invalid email")
  ) {
    return "Informe um e-mail válido.";
  }
  if (
    code === "PASSWORD_TOO_SHORT" ||
    message.includes("password too short")
  ) {
    return "A senha deve ter pelo menos 8 caracteres.";
  }

  return fallback;
}
