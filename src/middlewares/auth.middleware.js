import { createRemoteJWKSet, jwtVerify } from "jose";

let JWKS;

function getJWKS() {
  if (!JWKS) {
    if (!process.env.AUTH_JWKS_URL) {
      throw new Error("AUTH_JWKS_URL is not configured.");
    }

    JWKS = createRemoteJWKSet(new URL(process.env.AUTH_JWKS_URL));
  }

  return JWKS;
}

export async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith("Bearer ")) {
      return res.status(401).json({
        message: "Authentication required.",
      });
    }

    const token = authHeader.split(" ")[1];

    const { payload } = await jwtVerify(token, getJWKS(), {
      issuer: process.env.AUTH_ISSUER,
      audience: process.env.AUTH_AUDIENCE,
    });

    if (!payload.sub) {
      return res.status(401).json({
        message: "Invalid authentication token.",
      });
    }

    req.user = {
      id: payload.id || payload.sub,
      email: payload.email,
      role: payload.role || "customer",
      sub: payload.sub,
    };

    next();
  } catch (error) {
    if (error.message === "AUTH_JWKS_URL is not configured.") {
      console.error(error.message);

      return res.status(500).json({
        message: "Authentication service configuration error.",
      });
    }

    return res.status(401).json({
      message: "Invalid or expired authentication token.",
    });
  }
}
