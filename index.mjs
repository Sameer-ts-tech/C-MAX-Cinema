// =============================================================
//  Book My Ticket — Chai Aur SQL Hackathon
// =============================================================
//
//  SQL SETUP – run these once in your PostgreSQL database:
//
//  CREATE TABLE seats (
//      id SERIAL PRIMARY KEY,
//      name VARCHAR(255),
//      isbooked INT DEFAULT 0
//  );
//  INSERT INTO seats (isbooked) SELECT 0 FROM generate_series(1, 20);
//
//  CREATE TABLE users (
//      id SERIAL PRIMARY KEY,
//      username VARCHAR(255) UNIQUE NOT NULL,
//      email VARCHAR(255) UNIQUE NOT NULL,
//      password VARCHAR(255) NOT NULL,
//      created_at TIMESTAMP DEFAULT NOW()
//  );
//
//  ALTER TABLE seats ADD COLUMN IF NOT EXISTS booked_by INT REFERENCES users(id);
//


import express from "express";
import pg from "pg";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { dirname } from "path";
import { fileURLToPath } from "url";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config(); // Load .env file

const __dirname = dirname(fileURLToPath(import.meta.url));

const port = process.env.PORT || 8080;
const JWT_SECRET = process.env.JWT_SECRET || "chai_aur_sql_secret_key_2024";


const poolConfig = process.env.DATABASE_URL
  ? {
      connectionString: process.env.DATABASE_URL,
      max: 20,
      connectionTimeoutMillis: 0,
      idleTimeoutMillis: 0,
    }
  : {
      host: process.env.DB_HOST || "localhost",
      port: Number(process.env.DB_PORT) || 5432,
      user: process.env.DB_USER || "postgres",
      password: process.env.DB_PASSWORD || "postgres",
      database: process.env.DB_NAME || "sql_class_2_db",
      max: 20,
      connectionTimeoutMillis: 0,
      idleTimeoutMillis: 0,
    };

const pool = new pg.Pool(poolConfig);


console.log(
  process.env.DATABASE_URL
    ? `🐘 DB: Using DATABASE_URL connection string`
    : `🐘 DB: ${process.env.DB_HOST || "localhost"}:${process.env.DB_PORT || 5432}/${process.env.DB_NAME || "sql_class_2_db"}`
);


const movies = [
  {
    id: 1,
    title: "Dhurandhar The Revenge",
    genre: "Action / Thriller",
    duration: "2h 15m",
    rating: 8.4,
    language: "Hindi",
    showing: "Today, 7:00 PM",
    description: "Jassi ko ghar ki yaad kyu nhi aai?",
    image: "/images/dhurandhar.jpeg",  // Local image
  },
  {
    id: 2,
    title: "KGF",
    genre: "Action / Thriller",
    duration: "2h 45m",
    rating: 9.1,
    language: "Hindi",
    showing: "Today, 9:30 PM",
    description: "Rocky yaha ka Baap hai.",
    image: "/images/kgf.jpeg",  // 👈 paste your poster image URL here
  },
  {
    id: 3,
    title: "The Dark Knight",
    genre: "Action / Thriller",
    duration: "2h 32m",
    rating: 9.0,
    language: "English",
    showing: "Tomorrow, 6:00 PM",
    description: "Why so serious?",
    image: "/images/dark.jpeg",  // 👈 paste your poster image URL here
  },
];

function verifyToken(req, res, next) {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1]; 

  if (!token) {
    return res.status(401).json({ error: "Access denied. No token provided." });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded; // { userId, username, email }
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token." });
  }
}

const app = new express();
app.use(cors());
app.use(express.json()); 

// Serve static images folder
app.use("/images", express.static(__dirname + "/images"));

app.get("/", (req, res) => {
  res.sendFile(__dirname + "/index.html");
});
app.get("/seats", async (req, res) => {
  const result = await pool.query("select * from seats"); 
  res.send(result.rows);
});
app.put("/:id/:name", async (req, res) => {
  try {
    const id = req.params.id;
    const name = req.params.name;

    if (id === "auth" || id === "api") {
      return res.status(404).json({ error: "Not found" });
    }
    // verify payment
    const conn = await pool.connect(); // pick a connection from the pool
    //begin transaction
    // KEEP THE TRANSACTION AS SMALL AS POSSIBLE
    await conn.query("BEGIN");
    //getting the row to make sure it is not booked
    /// $1 is a variable which we are passing in the array as the second parameter of query function,
    // Why do we use $1? -> this is to avoid SQL INJECTION
    // (If you do ${id} directly in the query string,
    // then it can be manipulated by the user to execute malicious SQL code)
    const sql = "SELECT * FROM seats where id = $1 and isbooked = 0 FOR UPDATE";
    const result = await conn.query(sql, [id]);

    //if no rows found then the operation should fail can't book
 
    if (result.rowCount === 0) {
      await conn.query("ROLLBACK");
      conn.release();
      res.send({ error: "Seat already booked" });
      return;
    }
    const sqlU = "update seats set isbooked = 1, name = $2 where id = $1";
    const updateResult = await conn.query(sqlU, [id, name]); 
    await conn.query("COMMIT");
    conn.release(); 
    res.send(updateResult);
  } catch (ex) {
    console.log(ex);
    res.send(500);
  }
});

app.post("/auth/register", async (req, res) => {
  try {
    const { username, email, password } = req.body;

    if (!username || !email || !password) {
      return res
        .status(400)
        .json({ error: "username, email and password are required." });
    }

    if (password.length < 6) {
      return res
        .status(400)
        .json({ error: "Password must be at least 6 characters." });
    }

    const existingUser = await pool.query(
      "SELECT id FROM users WHERE email = $1 OR username = $2",
      [email, username]
    );

    if (existingUser.rowCount > 0) {
      return res
        .status(409)
        .json({ error: "User with this email or username already exists." });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const insertResult = await pool.query(
      "INSERT INTO users (username, email, password) VALUES ($1, $2, $3) RETURNING id, username, email, created_at",
      [username, email, hashedPassword]
    );

    const newUser = insertResult.rows[0];

    res.status(201).json({
      message: "User registered successfully! Please login to continue.",
      user: {
        id: newUser.id,
        username: newUser.username,
        email: newUser.email,
        created_at: newUser.created_at,
      },
    });
  } catch (ex) {
    console.error("Register error:", ex);
    res.status(500).json({ error: "Internal server error." });
  }
});

app.post("/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: "email and password are required." });
    }

    const result = await pool.query(
      "SELECT * FROM users WHERE email = $1",
      [email]
    );

    if (result.rowCount === 0) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const user = result.rows[0];

    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const token = jwt.sign(
      { userId: user.id, username: user.username, email: user.email },
      JWT_SECRET,
      { expiresIn: "24h" }
    );

    res.status(200).json({
      message: "Login successful!",
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
      },
    });
  } catch (ex) {
    console.error("Login error:", ex);
    res.status(500).json({ error: "Internal server error." });
  }
});

app.get("/auth/me", verifyToken, async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT id, username, email, created_at FROM users WHERE id = $1",
      [req.user.userId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "User not found." });
    }

    res.status(200).json({ user: result.rows[0] });
  } catch (ex) {
    console.error("Auth/me error:", ex);
    res.status(500).json({ error: "Internal server error." });
  }
});

// GET /api/movies/:id/seats — Get seats for a specific movie
app.get("/api/movies/:id/seats", async (req, res) => {
  try {
    const movieId = req.params.id;
    const result = await pool.query("SELECT * FROM seats WHERE movie_id = $1 ORDER BY seat_number", [movieId]);
    res.status(200).json(result.rows);
  } catch (ex) {
    console.error("Get seats error:", ex);
    res.status(500).json({ error: "Internal server error." });
  }
});

app.get("/api/movies", (req, res) => {
  res.status(200).json(movies);
});
app.put("/api/seats/:id/book", verifyToken, async (req, res) => {
  try {
    const id = req.params.id;
    const { userId, username } = req.user; 

    const conn = await pool.connect();

    await conn.query("BEGIN");

    const sql = "SELECT * FROM seats WHERE id = $1 AND isbooked = 0 FOR UPDATE";
    const result = await conn.query(sql, [id]);

    if (result.rowCount === 0) {
      await conn.query("ROLLBACK");
      conn.release();
      return res.status(409).json({ error: "Seat already booked or does not exist." });
    }

    const movieId = result.rows[0].movie_id;
    const MAX_SEATS_PER_USER = 4;

    const existingBookings = await conn.query(
      "SELECT id, seat_number FROM seats WHERE booked_by = $1 AND movie_id = $2 AND isbooked = 1 ORDER BY seat_number",
      [userId, movieId]
    );

    if (existingBookings.rowCount >= MAX_SEATS_PER_USER) {
      await conn.query("ROLLBACK");
      conn.release();
      const bookedIds = existingBookings.rows.map(r => `#${r.seat_number}`).join(", ");
      return res.status(409).json({
        error: `You have reached the maximum limit of ${MAX_SEATS_PER_USER} seats for this movie. Your seats: ${bookedIds}.`,
      });
    }

    const sqlUpdate =
      "UPDATE seats SET isbooked = 1, name = $2, booked_by = $3 WHERE id = $1 RETURNING *";
    const updateResult = await conn.query(sqlUpdate, [id, username, userId]);
    await conn.query("COMMIT");
    conn.release();

    res.status(200).json({
      message: `Seat #${updateResult.rows[0].seat_number} successfully booked for ${username}!`,
      seat: updateResult.rows[0],
    });
  } catch (ex) {
    console.error("Book seat error:", ex);
    res.status(500).json({ error: "Internal server error." });
  }
});

app.get("/api/bookings/mine", verifyToken, async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM seats WHERE booked_by = $1 AND isbooked = 1 ORDER BY movie_id, seat_number",
      [req.user.userId]
    );

    res.status(200).json({
      bookings: result.rows,
      count: result.rowCount,
    });
  } catch (ex) {
    console.error("My bookings error:", ex);
    res.status(500).json({ error: "Internal server error." });
  }
});

// DELETE /api/seats/:id/unbook — Cancel a seat booking (PROTECTED — only the owner can unbook)
app.delete("/api/seats/:id/unbook", verifyToken, async (req, res) => {
  try {
    const id = req.params.id;
    const { userId } = req.user;

    const conn = await pool.connect();
    await conn.query("BEGIN");

    // Check this seat is actually booked by the requesting user
    const check = await conn.query(
      "SELECT * FROM seats WHERE id = $1 AND booked_by = $2 AND isbooked = 1 FOR UPDATE",
      [id, userId]
    );

    if (check.rowCount === 0) {
      await conn.query("ROLLBACK");
      conn.release();
      return res.status(403).json({ error: "Seat not found or you did not book this seat." });
    }

    // Clear the booking
    const result = await conn.query(
      "UPDATE seats SET isbooked = 0, name = NULL, booked_by = NULL WHERE id = $1 RETURNING *",
      [id]
    );

    await conn.query("COMMIT");
    conn.release();

    res.status(200).json({
      message: `Seat #${id} unbooked successfully.`,
      seat: result.rows[0],
    });
  } catch (ex) {
    console.error("Unbook seat error:", ex);
    res.status(500).json({ error: "Internal server error." });
  }
});

app.listen(port, () => console.log(`🎬 Book My Ticket Server running on port: ${port}`));
