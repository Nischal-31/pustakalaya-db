-- Pustakalaya DB: live demo schema (same design as library_dbms.py, MySQL 8)
-- Apply as an admin:  sudo mysql < db/schema.sql
-- Safe to re-run: drops and rebuilds everything in pustakalaya_demo.

DROP DATABASE IF EXISTS pustakalaya_demo;
CREATE DATABASE pustakalaya_demo;
USE pustakalaya_demo;

-- ==================== TABLES ====================
CREATE TABLE members (
    member_id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    phone VARCHAR(15),
    membership_type ENUM('Student', 'Faculty', 'Public') DEFAULT 'Student',
    fine_due DECIMAL(6,2) DEFAULT 0.00,
    joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE books (
    book_id INT PRIMARY KEY AUTO_INCREMENT,
    title VARCHAR(150) NOT NULL,
    author VARCHAR(100),
    category VARCHAR(50),
    isbn VARCHAR(20) UNIQUE,
    copies_available INT DEFAULT 1 CHECK (copies_available >= 0)
);

CREATE TABLE borrowings (
    borrow_id INT PRIMARY KEY AUTO_INCREMENT,
    member_id INT,
    book_id INT,
    borrow_date DATE,
    due_date DATE,
    return_date DATE NULL,
    FOREIGN KEY (member_id) REFERENCES members(member_id) ON DELETE CASCADE,
    FOREIGN KEY (book_id) REFERENCES books(book_id) ON DELETE CASCADE
);

-- Temporal table: every version of every member
CREATE TABLE member_history (
    history_id INT PRIMARY KEY AUTO_INCREMENT,
    member_id INT,
    name VARCHAR(100),
    email VARCHAR(100),
    phone VARCHAR(15),
    membership_type VARCHAR(10),
    fine_due DECIMAL(6,2),
    valid_from TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP(6),
    valid_to TIMESTAMP(6) NULL,
    operation VARCHAR(10),
    INDEX idx_member_temporal (member_id, valid_from, valid_to)
);

-- Copy of the members layout with 5,000 generated rows, used only for the
-- indexing demo so the main members list stays readable.
CREATE TABLE index_demo (
    member_id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    fine_due DECIMAL(6,2) DEFAULT 0.00
);

-- ==================== INDEXES ====================
CREATE INDEX idx_member_email  ON members(email);
CREATE INDEX idx_member_fine   ON members(fine_due);
CREATE INDEX idx_book_category ON books(category);
CREATE INDEX idx_borrow_member ON borrowings(member_id);
CREATE INDEX idx_borrow_book   ON borrowings(book_id);
CREATE INDEX idx_borrow_due    ON borrowings(due_date);
CREATE INDEX idx_member_fine   ON index_demo(fine_due);

DELIMITER //

-- ==================== TRIGGERS ====================
CREATE TRIGGER member_after_insert
AFTER INSERT ON members
FOR EACH ROW
BEGIN
    INSERT INTO member_history (member_id, name, email, phone,
                                membership_type, fine_due, operation)
    VALUES (NEW.member_id, NEW.name, NEW.email, NEW.phone,
            NEW.membership_type, NEW.fine_due, 'INSERT');
END//

CREATE TRIGGER member_after_update
AFTER UPDATE ON members
FOR EACH ROW
BEGIN
    UPDATE member_history
    SET valid_to = CURRENT_TIMESTAMP(6)
    WHERE member_id = OLD.member_id AND valid_to IS NULL;

    INSERT INTO member_history (member_id, name, email, phone,
                                membership_type, fine_due, operation)
    VALUES (NEW.member_id, NEW.name, NEW.email, NEW.phone,
            NEW.membership_type, NEW.fine_due, 'UPDATE');
END//

CREATE TRIGGER member_after_delete
AFTER DELETE ON members
FOR EACH ROW
BEGIN
    UPDATE member_history
    SET valid_to = CURRENT_TIMESTAMP(6)
    WHERE member_id = OLD.member_id AND valid_to IS NULL;

    INSERT INTO member_history (member_id, name, email, phone,
                                membership_type, fine_due,
                                valid_to, operation)
    VALUES (OLD.member_id, OLD.name, OLD.email, OLD.phone,
            OLD.membership_type, OLD.fine_due,
            CURRENT_TIMESTAMP(6), 'DELETE');
END//

CREATE TRIGGER borrow_before_insert
BEFORE INSERT ON borrowings
FOR EACH ROW
BEGIN
    DECLARE available INT;
    SELECT copies_available INTO available
    FROM books WHERE book_id = NEW.book_id;

    IF available IS NULL OR available <= 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'No copies of this book are available';
    END IF;

    UPDATE books SET copies_available = copies_available - 1
    WHERE book_id = NEW.book_id;
END//

CREATE TRIGGER borrow_after_return
AFTER UPDATE ON borrowings
FOR EACH ROW
BEGIN
    IF OLD.return_date IS NULL AND NEW.return_date IS NOT NULL THEN
        UPDATE books SET copies_available = copies_available + 1
        WHERE book_id = NEW.book_id;
    END IF;
END//

-- ==================== STORED PROCEDURES ====================
CREATE PROCEDURE get_member_details(IN mid INT)
BEGIN
    SELECT m.member_id, m.name, m.membership_type, m.fine_due,
           b.title, br.borrow_date, br.due_date, br.return_date
    FROM members m
    LEFT JOIN borrowings br ON m.member_id = br.member_id
    LEFT JOIN books b ON br.book_id = b.book_id
    WHERE m.member_id = mid;
END//

CREATE PROCEDURE calculate_fine_statistics()
BEGIN
    SELECT COUNT(*)               AS total_members,
           ROUND(AVG(fine_due), 2) AS average_fine,
           MIN(fine_due)           AS min_fine,
           MAX(fine_due)           AS max_fine,
           SUM(fine_due)           AS total_fine
    FROM members;
END//

CREATE PROCEDURE apply_overdue_fines(IN as_of DATE, IN rate_per_day DECIMAL(5,2))
BEGIN
    UPDATE members m
    JOIN (
        SELECT member_id,
               SUM(DATEDIFF(as_of, due_date)) AS days_late
        FROM borrowings
        WHERE return_date IS NULL AND due_date < as_of
        GROUP BY member_id
    ) late ON m.member_id = late.member_id
    SET m.fine_due = m.fine_due + late.days_late * rate_per_day;

    SELECT ROW_COUNT() AS members_fined;
END//

-- Website "Reset demo" button. Runs with the definer's (admin's) rights, so
-- the web user never needs DDL privileges. Dates are relative to today so
-- one book is always 4 days overdue, as in the report.
CREATE PROCEDURE reset_demo()
SQL SECURITY DEFINER
BEGIN
    SET FOREIGN_KEY_CHECKS = 0;
    TRUNCATE TABLE borrowings;
    TRUNCATE TABLE members;
    TRUNCATE TABLE books;
    TRUNCATE TABLE member_history;
    SET FOREIGN_KEY_CHECKS = 1;

    INSERT INTO members (name, email, phone, membership_type, fine_due) VALUES
        ('Aarav Shrestha', 'aarav@email.com',  '9841000001', 'Student', 0.00),
        ('Sita Gurung',    'sita@email.com',   '9841000002', 'Faculty', 0.00),
        ('Bikash Thapa',   'bikash@email.com', '9841000003', 'Student', 25.00),
        ('Priya Karki',    'priya@email.com',  '9841000004', 'Public',  0.00),
        ('Rohan Adhikari', 'rohan@email.com',  '9841000005', 'Student', 10.00),
        ('Anisha Rai',     'anisha@email.com', '9841000006', 'Student', 0.00);

    INSERT INTO books (title, author, category, isbn, copies_available) VALUES
        ('Database System Concepts',         'Silberschatz',     'Database',   '978-0078022159', 3),
        ('Fundamentals of Database Systems', 'Elmasri',          'Database',   '978-0133970777', 2),
        ('Introduction to Algorithms',       'Cormen',           'Algorithms', '978-0262046305', 2),
        ('Clean Code',                       'Robert C. Martin', 'Software',   '978-0132350884', 1),
        ('Computer Networks',                'Tanenbaum',        'Networking', '978-0132126953', 2);

    INSERT INTO borrowings (member_id, book_id, borrow_date, due_date) VALUES
        (1, 1, CURDATE() - INTERVAL 18 DAY, CURDATE() - INTERVAL 4 DAY),
        (1, 3, CURDATE() - INTERVAL 9 DAY,  CURDATE() + INTERVAL 5 DAY),
        (2, 2, CURDATE() - INTERVAL 24 DAY, CURDATE() - INTERVAL 10 DAY),
        (3, 4, CURDATE() - INTERVAL 17 DAY, CURDATE() - INTERVAL 3 DAY),
        (5, 5, CURDATE() - INTERVAL 14 DAY, CURDATE()),
        (6, 1, CURDATE() - INTERVAL 7 DAY,  CURDATE() + INTERVAL 7 DAY);

    -- Same returns as the report, so the starting state matches it
    UPDATE borrowings SET return_date = CURDATE() - INTERVAL 11 DAY WHERE borrow_id = 3;
    UPDATE borrowings SET return_date = CURDATE() - INTERVAL 1 DAY  WHERE borrow_id = 5;
END//

DELIMITER ;

-- ==================== VIEWS ====================
CREATE VIEW member_summary AS
SELECT m.member_id,
       m.name,
       m.membership_type,
       m.fine_due,
       COUNT(br.borrow_id) AS total_borrowed,
       SUM(br.borrow_id IS NOT NULL AND br.return_date IS NULL) AS currently_holding
FROM members m
LEFT JOIN borrowings br ON m.member_id = br.member_id
GROUP BY m.member_id, m.name, m.membership_type, m.fine_due;

CREATE VIEW overdue_books AS
SELECT br.borrow_id, m.name AS member_name, b.title,
       br.due_date, DATEDIFF(CURDATE(), br.due_date) AS days_overdue
FROM borrowings br
JOIN members m ON br.member_id = m.member_id
JOIN books b ON br.book_id = b.book_id
WHERE br.return_date IS NULL AND br.due_date < CURDATE();

-- ==================== DATA ====================
SET SESSION cte_max_recursion_depth = 10000;
INSERT INTO index_demo (name, fine_due)
WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 5000)
SELECT CONCAT('Member ', n), (n * 7) % 200 FROM seq;
ANALYZE TABLE index_demo;

CALL reset_demo();
