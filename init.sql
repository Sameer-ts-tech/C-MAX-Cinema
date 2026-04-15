-- Book My Ticket — Auto-run DB initialization
-- This file is executed automatically on first container start

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(255) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS seats (
    id SERIAL PRIMARY KEY,
    seat_number INT NOT NULL,
    movie_id INT NOT NULL,
    name VARCHAR(255),
    isbooked INT DEFAULT 0,
    booked_by INT REFERENCES users(id)
);

-- Seed 50 seats for Movie 1 (Dhurandhar)
INSERT INTO seats (seat_number, movie_id, isbooked)
SELECT generate_series(1, 50), 1, 0
WHERE NOT EXISTS (SELECT 1 FROM seats WHERE movie_id = 1 LIMIT 1);

-- Seed 50 seats for Movie 2 (KGF)
INSERT INTO seats (seat_number, movie_id, isbooked)
SELECT generate_series(1, 50), 2, 0
WHERE NOT EXISTS (SELECT 1 FROM seats WHERE movie_id = 2 LIMIT 1);

-- Seed 50 seats for Movie 3 (The Dark Knight)
INSERT INTO seats (seat_number, movie_id, isbooked)
SELECT generate_series(1, 50), 3, 0
WHERE NOT EXISTS (SELECT 1 FROM seats WHERE movie_id = 3 LIMIT 1);
