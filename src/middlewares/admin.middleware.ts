// import type { Request, Response, NextFunction } from "express";
// import jwt from "jsonwebtoken";
// import { getJwtSecret } from "../utils/jwtSecret.js";
// const JWT_SECRET = process.env.JWT_SECRET;

// if (!JWT_SECRET) {
//   throw new Error("JWT_SECRET is not defined");
// }

// export function requireAdmin(
//   req: Request,
//   res: Response,
//   next: NextFunction
// ) {
//   try {
//     const token = req.cookies?.admin_token;

//     if (!token) {
//       return res.status(401).json({
//         message: "Admin authentication required",
//       });
//     }

//     const decoded = jwt.verify(token, getJwtSecret()) as {
//       role?: string;
//       loginId?: string;
//     };

//     if (
//       decoded.role !== "ADMIN" ||
//       !process.env.ADMIN_LOGIN_ID ||
//       decoded.loginId !== process.env.ADMIN_LOGIN_ID
//     ) {
//       return res.status(403).json({
//         message: "Admin access denied",
//       });
//     }

//     next();
//   } catch {
//     return res.status(401).json({
//       message: "Invalid or expired admin session",
//     });
//   }
// }

import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { getJwtSecret } from "../utils/jwtSecret.js";
import { prisma } from "../../prisma/prisma.js";// Adjust to your existing Prisma import path

export async function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const token = req.cookies?.admin_token;

    if (!token) {
      return res.status(401).json({
        message: "Admin authentication required",
      });
    }

    const decoded = jwt.verify(token, getJwtSecret()) as {
      role?: string;
      adminId?: string;
    };

    if (decoded.role !== "ADMIN" || !decoded.adminId) {
      return res.status(403).json({
        message: "Admin access denied",
      });
    }

    const admin = await prisma.admin.findUnique({
      where: {
        id: decoded.adminId,
      },
      select: {
        id: true,
        isActive: true,
      },
    });

    if (!admin || !admin.isActive) {
      return res.status(403).json({
        message: "Admin account is inactive or unavailable",
      });
    }

    return next();
  } catch {
    return res.status(401).json({
      message: "Invalid or expired admin session",
    });
  }
}
