"""
library_dbms.py
Simple Library DBMS Implementation using Python and MySQL
Advanced Database Project - Kathmandu College of Technology

Demonstrates:
  1. CRUD operations
  2. Temporal database (member history)
  3. Indexing and query optimization
  4. Triggers
  5. Stored procedures
  6. Views
"""

import os
import mysql.connector
from mysql.connector import Error
import pandas as pd
import warnings

warnings.filterwarnings('ignore')


class LibraryDBMS:

    # Columns that update_member() is allowed to change (prevents SQL injection
    # through the column name, which cannot be passed as a query parameter)
    UPDATABLE_FIELDS = {'name', 'email', 'phone', 'membership_type', 'fine_due'}

    def __init__(self, host='localhost', user='root',
                 password=os.getenv('MYSQL_PASSWORD', 'your_password'),
                 database='library_dbms'):
        """
        Initialize database connection settings

        Parameters:
        - host: MySQL server host
        - user: MySQL username
        - password: MySQL password
        - database: Database name
        """
        self.host = host
        self.user = user
        self.password = password
        self.database = database
        self.connection = None
        self.cursor = None

    # ==================== CONNECTION ====================
    def connect(self):
        """Establish connection to MySQL server and select the database"""
        try:
            self.connection = mysql.connector.connect(
                host=self.host,
                user=self.user,
                password=self.password
            )
            self.cursor = self.connection.cursor()
            print("Connected to MySQL server successfully!")

            # Create database if not exists
            self.cursor.execute(f"CREATE DATABASE IF NOT EXISTS {self.database}")
            self.cursor.execute(f"USE {self.database}")
            print(f"Using database: {self.database}")
        except Error as e:
            print(f"Error connecting to MySQL: {e}")

    def disconnect(self):
        """Close database connection"""
        if self.connection and self.connection.is_connected():
            self.cursor.close()
            self.connection.close()
            print("Database connection closed")

    def execute_query(self, query, params=None, fetch=False):
        """Run a query; return rows if fetch=True, else commit and return True"""
        try:
            if params:
                self.cursor.execute(query, params)
            else:
                self.cursor.execute(query)
            if fetch:
                return self.cursor.fetchall()
            self.connection.commit()
            return True
        except Error as e:
            print(f"Error executing query: {e}")
            return None

    def fetch_df(self, query, params=None):
        """Run a SELECT query and return the result as a pandas DataFrame"""
        rows = self.execute_query(query, params, fetch=True)
        if rows is None:
            return None
        columns = [desc[0] for desc in self.cursor.description]
        return pd.DataFrame(rows, columns=columns)

    def show_table(self, table_name):
        """Display table contents as pandas DataFrame"""
        return self.fetch_df(f"SELECT * FROM {table_name}")

    # ==================== SETUP ====================
    def setup_database(self):
        """Create initial tables for demonstration"""
        print("Setting up database tables...\n")

        # Drop existing objects (child tables first, so foreign keys don't block)
        self.execute_query("SET FOREIGN_KEY_CHECKS = 0")
        for table in ['borrowings', 'member_history', 'books', 'members']:
            self.execute_query(f"DROP TABLE IF EXISTS {table}")
        self.execute_query("SET FOREIGN_KEY_CHECKS = 1")

        # Members table
        create_members = """
        CREATE TABLE members (
            member_id INT PRIMARY KEY AUTO_INCREMENT,
            name VARCHAR(100) NOT NULL,
            email VARCHAR(100) UNIQUE NOT NULL,
            phone VARCHAR(15),
            membership_type ENUM('Student', 'Faculty', 'Public') DEFAULT 'Student',
            fine_due DECIMAL(6,2) DEFAULT 0.00,
            joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """
        self.execute_query(create_members)
        print("Created 'members' table")

        # Books table
        create_books = """
        CREATE TABLE books (
            book_id INT PRIMARY KEY AUTO_INCREMENT,
            title VARCHAR(150) NOT NULL,
            author VARCHAR(100),
            category VARCHAR(50),
            isbn VARCHAR(20) UNIQUE,
            copies_available INT DEFAULT 1 CHECK (copies_available >= 0)
        )
        """
        self.execute_query(create_books)
        print("Created 'books' table")

        # Borrowings table (junction table between members and books)
        create_borrowings = """
        CREATE TABLE borrowings (
            borrow_id INT PRIMARY KEY AUTO_INCREMENT,
            member_id INT,
            book_id INT,
            borrow_date DATE,
            due_date DATE,
            return_date DATE NULL,
            FOREIGN KEY (member_id) REFERENCES members(member_id) ON DELETE CASCADE,
            FOREIGN KEY (book_id) REFERENCES books(book_id) ON DELETE CASCADE
        )
        """
        self.execute_query(create_borrowings)
        print("Created 'borrowings' table")
        print("\nDatabase setup complete!\n")

    # ==================== 1. CRUD OPERATIONS ====================
    def insert_member(self, name, email, phone, membership_type='Student', fine_due=0.00):
        """CREATE: Insert a new member"""
        query = """
        INSERT INTO members (name, email, phone, membership_type, fine_due)
        VALUES (%s, %s, %s, %s, %s)
        """
        result = self.execute_query(query, (name, email, phone, membership_type, fine_due))
        if result:
            print(f"Inserted member: {name}")
        return result

    def read_members(self, member_id=None):
        """READ: Retrieve one member (by id) or all members"""
        if member_id:
            return self.fetch_df("SELECT * FROM members WHERE member_id = %s", (member_id,))
        return self.fetch_df("SELECT * FROM members")

    def update_member(self, member_id, field, value):
        """UPDATE: Change one field of a member"""
        if field not in self.UPDATABLE_FIELDS:
            print(f"Field '{field}' cannot be updated")
            return None
        query = f"UPDATE members SET {field} = %s WHERE member_id = %s"
        result = self.execute_query(query, (value, member_id))
        if result:
            print(f"Updated member {member_id}: {field} = {value}")
        return result

    def delete_member(self, member_id):
        """DELETE: Remove a member (their borrowings are removed by CASCADE)"""
        query = "DELETE FROM members WHERE member_id = %s"
        result = self.execute_query(query, (member_id,))
        if result:
            print(f"Deleted member with ID: {member_id}")
        return result

    def borrow_book(self, member_id, book_id, borrow_date, due_date):
        """Record that a member borrowed a book"""
        query = """
        INSERT INTO borrowings (member_id, book_id, borrow_date, due_date)
        VALUES (%s, %s, %s, %s)
        """
        result = self.execute_query(query, (member_id, book_id, borrow_date, due_date))
        if result:
            print(f"Member {member_id} borrowed book {book_id}")
        return result

    def return_book(self, borrow_id, return_date):
        """Mark a borrowing as returned"""
        query = "UPDATE borrowings SET return_date = %s WHERE borrow_id = %s"
        result = self.execute_query(query, (return_date, borrow_id))
        if result:
            print(f"Borrowing {borrow_id} returned on {return_date}")
        return result

    # ==================== 2. TEMPORAL DATABASE ====================
    def setup_temporal_table(self):
        """Create temporal table to track member history"""
        self.execute_query("DROP TABLE IF EXISTS member_history")
        create_history = """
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
        )
        """
        self.execute_query(create_history)
        print("Created temporal table 'member_history'")

    def get_member_history(self, member_id):
        """Retrieve every recorded version of a member"""
        query = """
        SELECT history_id, member_id, name, membership_type, fine_due,
               valid_from, valid_to, operation
        FROM member_history
        WHERE member_id = %s
        ORDER BY history_id
        """
        return self.fetch_df(query, (member_id,))

    def get_member_as_of(self, member_id, point_in_time):
        """Temporal query: the member's data as it was at a given moment"""
        query = """
        SELECT member_id, name, membership_type, fine_due, valid_from, valid_to
        FROM member_history
        WHERE member_id = %s
          AND operation <> 'DELETE'
          AND valid_from <= %s
          AND (valid_to IS NULL OR valid_to > %s)
        """
        return self.fetch_df(query, (member_id, point_in_time, point_in_time))

    # ==================== 3. INDEXING ====================
    def create_indexes(self):
        """Create indexes on frequently queried columns"""
        indexes = [
            ("idx_member_email", "members", "email"),
            ("idx_member_fine", "members", "fine_due"),
            ("idx_book_category", "books", "category"),
            ("idx_borrow_member", "borrowings", "member_id"),
            ("idx_borrow_book", "borrowings", "book_id"),
            ("idx_borrow_due", "borrowings", "due_date"),
        ]
        for idx_name, table, column in indexes:
            # Drop if exists (MySQL has no DROP INDEX IF EXISTS)
            exists = self.execute_query(
                """SELECT COUNT(*) FROM information_schema.statistics
                   WHERE table_schema = %s AND table_name = %s AND index_name = %s""",
                (self.database, table, idx_name), fetch=True)
            if exists and exists[0][0] > 0:
                self.execute_query(f"DROP INDEX {idx_name} ON {table}")
            self.execute_query(f"CREATE INDEX {idx_name} ON {table}({column})")
            print(f"Created index: {idx_name} on {table}({column})")

    def drop_index(self, idx_name, table):
        """Drop one index (used to compare query plans before/after)"""
        self.execute_query(f"DROP INDEX {idx_name} ON {table}")
        print(f"Dropped index: {idx_name}")

    def show_indexes(self, table_name):
        """Show all indexes on a table"""
        df = self.fetch_df(f"SHOW INDEXES FROM {table_name}")
        if df is not None:
            return df[['Key_name', 'Column_name', 'Index_type', 'Non_unique']]
        return None

    def explain_query(self, query, params=None):
        """Show MySQL's execution plan for a query"""
        df = self.fetch_df(f"EXPLAIN {query}", params)
        if df is not None:
            return df[['table', 'type', 'possible_keys', 'key', 'rows', 'Extra']]
        return None

    # ==================== 4. TRIGGERS ====================
    def setup_triggers(self):
        """Create triggers for automatic history logging and stock control"""
        triggers = ['member_after_insert', 'member_after_update',
                    'member_after_delete', 'borrow_before_insert',
                    'borrow_after_return']
        for trigger in triggers:
            self.execute_query(f"DROP TRIGGER IF EXISTS {trigger}")

        # Ensure member_history table exists
        self.setup_temporal_table()

        # Trigger 1: After INSERT on members
        trigger_insert = """
        CREATE TRIGGER member_after_insert
        AFTER INSERT ON members
        FOR EACH ROW
        BEGIN
            INSERT INTO member_history (member_id, name, email, phone,
                                        membership_type, fine_due, operation)
            VALUES (NEW.member_id, NEW.name, NEW.email, NEW.phone,
                    NEW.membership_type, NEW.fine_due, 'INSERT');
        END
        """
        self.execute_query(trigger_insert)
        print("Created trigger: member_after_insert")

        # Trigger 2: After UPDATE on members (close old version, open new one)
        trigger_update = """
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
        END
        """
        self.execute_query(trigger_update)
        print("Created trigger: member_after_update")

        # Trigger 3: After DELETE on members (close version, keep final record)
        trigger_delete = """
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
        END
        """
        self.execute_query(trigger_delete)
        print("Created trigger: member_after_delete")

        # Trigger 4: Before INSERT on borrowings (business rule: stock control)
        trigger_borrow = """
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
        END
        """
        self.execute_query(trigger_borrow)
        print("Created trigger: borrow_before_insert")

        # Trigger 5: After UPDATE on borrowings (book returned -> stock back)
        trigger_return = """
        CREATE TRIGGER borrow_after_return
        AFTER UPDATE ON borrowings
        FOR EACH ROW
        BEGIN
            IF OLD.return_date IS NULL AND NEW.return_date IS NOT NULL THEN
                UPDATE books SET copies_available = copies_available + 1
                WHERE book_id = NEW.book_id;
            END IF;
        END
        """
        self.execute_query(trigger_return)
        print("Created trigger: borrow_after_return")

    def show_triggers(self):
        """Display all triggers in the database"""
        df = self.fetch_df("SHOW TRIGGERS")
        if df is not None:
            return df[['Trigger', 'Event', 'Table', 'Timing']]
        return None

    # ==================== 5. STORED PROCEDURES ====================
    def create_stored_procedures(self):
        """Create stored procedures for common operations"""
        for proc in ['get_member_details', 'calculate_fine_statistics',
                     'apply_overdue_fines']:
            self.execute_query(f"DROP PROCEDURE IF EXISTS {proc}")

        # Procedure 1: Member with all borrowed books
        proc_member_details = """
        CREATE PROCEDURE get_member_details(IN mid INT)
        BEGIN
            SELECT m.member_id, m.name, m.membership_type, m.fine_due,
                   b.title, br.borrow_date, br.due_date, br.return_date
            FROM members m
            LEFT JOIN borrowings br ON m.member_id = br.member_id
            LEFT JOIN books b ON br.book_id = b.book_id
            WHERE m.member_id = mid;
        END
        """
        self.execute_query(proc_member_details)
        print("Created procedure: get_member_details")

        # Procedure 2: Aggregate fine statistics
        proc_fine_stats = """
        CREATE PROCEDURE calculate_fine_statistics()
        BEGIN
            SELECT COUNT(*)            AS total_members,
                   ROUND(AVG(fine_due), 2) AS average_fine,
                   MIN(fine_due)       AS min_fine,
                   MAX(fine_due)       AS max_fine,
                   SUM(fine_due)       AS total_fine
            FROM members;
        END
        """
        self.execute_query(proc_fine_stats)
        print("Created procedure: calculate_fine_statistics")

        # Procedure 3: Charge a fine for every overdue, unreturned book
        proc_apply_fines = """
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
        END
        """
        self.execute_query(proc_apply_fines)
        print("Created procedure: apply_overdue_fines")

    def call_procedure(self, procedure_name, params=None):
        """Execute a stored procedure and return its first result set"""
        try:
            if params:
                placeholders = ', '.join(['%s'] * len(params))
                self.cursor.execute(f"CALL {procedure_name}({placeholders})", params)
            else:
                self.cursor.execute(f"CALL {procedure_name}()")

            result = self.cursor.fetchall()
            columns = [d[0] for d in self.cursor.description] if self.cursor.description else None

            # Consume remaining result sets to avoid "Commands out of sync"
            while self.cursor.nextset():
                pass
            self.connection.commit()

            if result and columns:
                return pd.DataFrame(result, columns=columns)
            return None
        except Error as e:
            print(f"Error calling procedure: {e}")
            try:
                while self.cursor.nextset():
                    pass
            except Exception:
                pass
            return None

    # ==================== 6. VIEWS ====================
    def create_views(self):
        """Create views for simplified data access"""
        for view in ['member_summary', 'overdue_books']:
            self.execute_query(f"DROP VIEW IF EXISTS {view}")

        # View 1: Member summary
        view_summary = """
        CREATE VIEW member_summary AS
        SELECT m.member_id,
               m.name,
               m.membership_type,
               m.fine_due,
               COUNT(br.borrow_id) AS total_borrowed,
               SUM(br.borrow_id IS NOT NULL AND br.return_date IS NULL) AS currently_holding
        FROM members m
        LEFT JOIN borrowings br ON m.member_id = br.member_id
        GROUP BY m.member_id, m.name, m.membership_type, m.fine_due
        """
        self.execute_query(view_summary)
        print("Created view: member_summary")

        # View 2: Overdue books
        view_overdue = """
        CREATE VIEW overdue_books AS
        SELECT br.borrow_id, m.name AS member_name, b.title,
               br.due_date, DATEDIFF(CURDATE(), br.due_date) AS days_overdue
        FROM borrowings br
        JOIN members m ON br.member_id = m.member_id
        JOIN books b ON br.book_id = b.book_id
        WHERE br.return_date IS NULL AND br.due_date < CURDATE()
        """
        self.execute_query(view_overdue)
        print("Created view: overdue_books")

    def query_view(self, view_name):
        """Query a view"""
        return self.fetch_df(f"SELECT * FROM {view_name}")

    # ==================== HELPER METHODS ====================
    def insert_sample_data(self):
        """Insert sample data for demonstration"""
        members = [
            ('Aarav Shrestha', 'aarav@email.com', '9841000001', 'Student', 0.00),
            ('Sita Gurung', 'sita@email.com', '9841000002', 'Faculty', 0.00),
            ('Bikash Thapa', 'bikash@email.com', '9841000003', 'Student', 25.00),
            ('Priya Karki', 'priya@email.com', '9841000004', 'Public', 0.00),
            ('Rohan Adhikari', 'rohan@email.com', '9841000005', 'Student', 10.00),
        ]
        for m in members:
            self.insert_member(*m)

        books = [
            ('Database System Concepts', 'Silberschatz', 'Database', '978-0078022159', 3),
            ('Fundamentals of Database Systems', 'Elmasri', 'Database', '978-0133970777', 2),
            ('Introduction to Algorithms', 'Cormen', 'Algorithms', '978-0262046305', 2),
            ('Clean Code', 'Robert C. Martin', 'Software', '978-0132350884', 1),
            ('Computer Networks', 'Tanenbaum', 'Networking', '978-0132126953', 2),
        ]
        query = """
        INSERT INTO books (title, author, category, isbn, copies_available)
        VALUES (%s, %s, %s, %s, %s)
        """
        for b in books:
            self.execute_query(query, b)
        print("Sample books inserted")

    def insert_bulk_members(self, count):
        """Insert many generated members (to make index effects visible)"""
        types = ['Student', 'Faculty', 'Public']
        rows = [(f'Member {i}', f'member{i}@email.com', f'98{i:08d}',
                 types[i % 3], (i * 7) % 200) for i in range(1, count + 1)]
        self.cursor.executemany(
            """INSERT INTO members (name, email, phone, membership_type, fine_due)
               VALUES (%s, %s, %s, %s, %s)""", rows)
        self.connection.commit()
        print(f"Inserted {count} generated members")

    def print_separator(self, title):
        """Print a formatted section separator"""
        print("\n" + "=" * 60)
        print(f" {title}")
        print("=" * 60 + "\n")