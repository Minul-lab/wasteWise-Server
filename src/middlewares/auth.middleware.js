import mongoose from "mongoose";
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

    const userId = String(payload.id || payload.sub || "");

    if (!mongoose.isObjectIdOrHexString(userId)) {
      return res.status(401).json({
        message: "Invalid authentication token.",
      });
    }

    const user = await mongoose.connection
      .collection("user")
      .findOne(
        { _id: new mongoose.Types.ObjectId(userId) },
        { projection: { role: 1, email: 1 } },
      );

    if (!user) {
      return res.status(401).json({
        message: "Authenticated user not found.",
      });
    }

    const role = user.role || "customer";

    if (!["admin", "operator", "customer"].includes(role)) {
      return res.status(403).json({
        message: "Invalid user role.",
      });
    }

    req.user = {
      id: String(user._id),
      email: user.email,
      role,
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

    console.error("Authentication error:", error.message);

    return res.status(401).json({
      message: "Invalid or expired authentication token.",
    });
  }
}
