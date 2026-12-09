import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { prisma } from "../db.js";
import { getJwtSecret } from "../utils/jwtSecret.js";

const router = Router();

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error("JWT_SECRET is not defined");
}

// ==========================================
// REGISTER CUSTOMER
// ==========================================

/* ADMIN AUTHENTICATION */

const adminCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: (process.env.NODE_ENV === "production" ? "none" : "lax") as
    "none" | "lax",
  path: "/",
  maxAge: 8 * 60 * 60 * 1000, // 8 hours
};

// router.post("/admin/login", async (req, res) => {
//   try {
//     console.log("ADMIN LOGIN REQUEST:", {
//       method: req.method,
//       url: req.originalUrl,
//       contentType: req.headers["content-type"],
//       bodyType: typeof req.body,
//       bodyKeys:
//         req.body && typeof req.body === "object"
//           ? Object.keys(req.body)
//           : [],
//     });
//     const body = req.body ?? {};
//     const { loginId, password } = body;
//     console.log("Admin login validation:", {
//       loginIdIsString: typeof loginId === "string",
//       passwordIsString: typeof password === "string",
//       loginIdPresent: Boolean(loginId?.trim()),
//       passwordPresent: Boolean(password),
//     });

//     if (
//       typeof loginId !== "string" ||
//       typeof password !== "string" ||
//       !loginId.trim() ||
//       !password
//     ) {
//       return res.status(400).json({
//         message: "Login ID and password are required",
//       });
//     }


//     const configuredLoginId = process.env.ADMIN_LOGIN_ID;
//     const configuredPasswordHash = process.env.ADMIN_PASSWORD_HASH;

//     if (!configuredLoginId || !configuredPasswordHash) {
//       return res.status(503).json({
//         message: "Admin authentication is not configured",
//       });
//     }

//     if (
//       typeof loginId !== "string" ||
//       typeof password !== "string" ||
//       !loginId ||
//       !password
//     ) {
//       return res.status(400).json({
//         message: "Login ID and password are required",
//       });
//     }
//     console.log("Admin credential check:", {
//       loginIdMatches:
//         loginId === process.env.ADMIN_LOGIN_ID,
//       passwordHashConfigured:
//         Boolean(process.env.ADMIN_PASSWORD_HASH),
//       passwordHashLooksLikeBcrypt:
//         /^\$2[aby]\$\d{2}\$/.test(
//           process.env.ADMIN_PASSWORD_HASH ?? ""
//         ),
//     });
//     console.log("Admin login ID diagnostic:", {
//       submittedLength: loginId.length,
//       configuredLength: (process.env.ADMIN_LOGIN_ID ?? "").length,
//       matchesExactly: loginId === process.env.ADMIN_LOGIN_ID,
//     });

//     const validLoginId = loginId === configuredLoginId;
//     const validPassword = await bcrypt.compare(
//       password,
//       configuredPasswordHash
//     );
//     console.log("Admin password verification:", {
//       validPassword,
//     });

//     if (!validLoginId || !validPassword) {
//       return res.status(401).json({
//         message: "Invalid admin login ID or password",
//       });
//     }

//     const token = jwt.sign(
//       { role: "ADMIN", loginId: configuredLoginId },
//       JWT_SECRET,
//       { expiresIn: "8h" }
//     );

//     res.cookie("admin_token", token, adminCookieOptions);

//     return res.status(200).json({
//       message: "Admin login successful",
//       admin: { loginId: configuredLoginId },
//     });
//   } catch (error) {
//     console.error("Admin login error:", error);
//     return res.status(500).json({
//       message: "Admin login failed",
//     });
//   }
// });

// router.get("/admin/me", (req, res) => {
//   try {
//     const token = req.cookies?.admin_token;

//     if (!token) {
//       return res.status(401).json({
//         message: "Admin not authenticated",
//       });
//     }

//     const decoded = jwt.verify(token, JWT_SECRET) as {
//       role?: string;
//       loginId?: string;
//     };

//     if (
//       decoded.role !== "ADMIN" ||
//       decoded.loginId !== process.env.ADMIN_LOGIN_ID
//     ) {
//       return res.status(403).json({
//         message: "Admin access denied",
//       });
//     }

//     return res.status(200).json({
//       admin: { loginId: decoded.loginId },
//     });
//   } catch {
//     return res.status(401).json({
//       message: "Admin session is invalid or expired",
//     });
//   }
// });

router.post("/admin/login", async (req, res) => {
  try {
    const body = req.body ?? {};
    const { loginId, password } = body;

    // Validate input
    if (
      typeof loginId !== "string" ||
      typeof password !== "string" ||
      !loginId.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: "Login ID and password are required",
      });
    }

    // Find admin in the database
    const admin = await prisma.admin.findUnique({
      where: {
        loginId: loginId.trim(),
      },
    });

    // Reject invalid or inactive accounts
    if (!admin || !admin.isActive) {
      return res.status(401).json({
        message: "Invalid admin login ID or password",
      });
    }

    // Verify bcrypt password hash
    const validPassword = await bcrypt.compare(
      password,
      admin.passwordHash
    );

    if (!validPassword) {
      return res.status(401).json({
        message: "Invalid admin login ID or password",
      });
    }

    // Create JWT session
    const token = jwt.sign(
      {
        role: "ADMIN",
        adminId: admin.id,
      },
      JWT_SECRET,
      { expiresIn: "8h" }
    );

    // Set HTTP-only authentication cookie
    res.cookie("admin_token", token, adminCookieOptions);

    // Return safe admin details
    return res.status(200).json({
      message: "Admin login successful",
      admin: {
        id: admin.id,
        loginId: admin.loginId,
      },
    });
  } catch (error) {
    console.error("Admin login error:", error);

    return res.status(500).json({
      message: "Admin login failed",
    });
  }
});

router.get("/admin/me", async (req, res) => {
  try {
    const token = req.cookies?.admin_token;

    if (!token) {
      return res.status(401).json({
        message: "Admin not authenticated",
      });
    }

    const decoded = jwt.verify(token, JWT_SECRET) as {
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
        loginId: true,
        isActive: true,
      },
    });

    if (!admin || !admin.isActive) {
      res.clearCookie("admin_token", adminCookieOptions);

      return res.status(401).json({
        message: "Admin account is inactive or no longer exists",
      });
    }

    return res.status(200).json({
      admin: {
        id: admin.id,
        loginId: admin.loginId,
      },
    });
  } catch {
    return res.status(401).json({
      message: "Admin session is invalid or expired",
    });
  }
});

router.post("/admin/logout", (_req, res) => {
  res.clearCookie("admin_token", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    path: "/",
  });

  return res.status(200).json({
    message: "Admin logged out successfully",
  });
});

router.post("/register", async (req, res) => {
  try {
    const { name,mobile, password } = req.body;

    if (!name||!mobile || !password) {
      return res.status(400).json({
        message: "Name, Mobile number and password are required",
      });
    }

    if (!/^\d{10}$/.test(mobile)) {
      return res.status(400).json({
        message: "Mobile number must contain 10 digits",
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        message: "Password must be at least 6 characters",
      });
    }

    // Check existing customer
    const existingUser = await prisma.user.findUnique({
      where: {
        mobile,
      },
    });

    if (existingUser) {
      return res.status(409).json({
        message: "Customer already exists",
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(
      password,
      10
    );

    // Create customer
    const user = await prisma.user.create({
      data: {
        name: name.trim(),
        mobile,
        password: hashedPassword,
      },
    });

    return res.status(201).json({
      message: "Customer registered successfully",
      user: {
        id: user.id,
        name: user.name,
        mobile: user.mobile,
      },
    });
  } catch (error) {
    console.error(
      "Customer registration error:",
      error
    );

    return res.status(500).json({
      message: "Failed to register customer",
    });
  }
});

// ==========================================
// LOGIN CUSTOMER
// ==========================================

router.post("/login", async (req, res) => {
  try {
    const { mobile, password } = req.body;

    if (!mobile || !password) {
      return res.status(400).json({
        message: "Mobile number and password are required",
      });
    }

    // Find customer
    const user = await prisma.user.findUnique({
      where: {
        mobile,
      },
    });

    if (!user) {
      return res.status(401).json({
        message: "Invalid mobile number or password",
      });
    }

    // Compare password
    const passwordMatch = await bcrypt.compare(
      password,
      user.password
    );

    if (!passwordMatch) {
      return res.status(401).json({
        message: "Invalid mobile number or password",
      });
    }

    // Create JWT
    const token = jwt.sign(
      { userId: user.id, mobile: user.mobile },
      getJwtSecret(),
      { expiresIn: "7d" }
    );
    // Store token in HttpOnly cookie
    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite:
        process.env.NODE_ENV === "production"
          ? "none"
          : "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path:"/",
    });

    return res.status(200).json({
      message: "Login successful",
      user: {
        id: user.id,
        name: user.name,
        mobile: user.mobile,
        avatarUrl: user.avatarUrl,
      },
    });
  } catch (error) {
    console.error(
      "Customer login error:",
      error
    );

    return res.status(500).json({
      message: "Failed to login",
    });
  }
});
// router.post("/logout", (req, res) => {
//   res.clearCookie("customerToken", {
//     httpOnly: true,
//     secure: process.env.NODE_ENV === "production",
//     sameSite: "none",
//   });

//   return res.status(200).json({
//     message: "Logged out successfully",
//   });
// });
// ==========================================
// CURRENT CUSTOMER
// ==========================================

// router.get("/me", async (req, res) => {
//   try {
//     const token = req.cookies?.token;

//     if (!token) {
//       return res.status(401).json({
//         message: "Not authenticated",
//       });
//     }

//     const decoded = jwt.verify(token, getJwtSecret()
//     ) as {
//       userId: number;
//       mobile: string;
//     };

//     const user = await prisma.user.findUnique({
//       where: {
//         id: decoded.userId,
//       },
//     });

//     if (!user) {
//       return res.status(401).json({
//         message: "Customer not found",
//       });
//     }

//     return res.status(200).json({
//       user: {
//         id: user.id,
//         mobile: user.mobile,
//       },
//     });
//   } catch (error) {
//     return res.status(401).json({
//       message: "Invalid or expired session",
//     });
//   }
// });


// import jwt, { JwtPayload } from "jsonwebtoken";

router.post("/logout", (req, res) => {
  res.clearCookie("token", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite:
      process.env.NODE_ENV === "production"
        ? "none"
        : "lax",
    path: "/",
  });

  return res.status(200).json({
    success: true,
    message: "Logged out successfully",
  });
});

router.get("/me", async (req, res) => {
  try {
    const token = req.cookies?.token;

    if (!token) {
      return res.status(401).json({
        message: "Not logged in",
      });
    }

    const decoded = jwt.verify(
      token,
      getJwtSecret()
    );

    // Validate JWT payload
    if (
      typeof decoded === "string" ||
      !("userId" in decoded) ||
      typeof decoded.userId !== "number"
    ) {
      return res.status(401).json({
        message: "Invalid token",
      });
    }

    const user = await prisma.user.findUnique({
      where: {
        id: decoded.userId,
      },
      select: {
        id: true,
        name: true,
        mobile: true,
        avatarUrl: true,
      },
    });

    if (!user) {
      return res.status(401).json({
        message: "Customer not found",
      });
    }

    return res.status(200).json({
      user,
    });

  } catch (error) {
    console.error("Customer authentication error:", error);

    return res.status(401).json({
      message: "Invalid or expired session",
    });
  }
});


// ==========================================
// LOGOUT
// ==========================================

router.post("/logout", (_req, res) => {
  res.clearCookie("token");

  return res.status(200).json({
    message: "Logout successful",
  });
});

export default router;