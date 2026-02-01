-- MySQL Vehicle Database Schema
-- Creates tables in testdb with comprehensive vehicle data
-- Designed for testing database management tools

-- Note: testdb database is automatically created by MYSQL_DATABASE environment variable

-- ============================================================================
-- Create tables in testdb (current database)
-- ============================================================================

-- CORE TABLES
CREATE TABLE manufacturers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    country VARCHAR(100) NOT NULL,
    founded_year INT,
    headquarters VARCHAR(255),
    website VARCHAR(255),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vehicle_types (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    description TEXT,
    category ENUM('passenger', 'commercial', 'motorcycle', 'heavy') NOT NULL DEFAULT 'passenger'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE fuel_types (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    description TEXT,
    is_electric BOOLEAN NOT NULL DEFAULT FALSE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vehicles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    vin VARCHAR(17) NOT NULL UNIQUE,
    manufacturer_id INT NOT NULL,
    model VARCHAR(100) NOT NULL,
    year INT NOT NULL,
    vehicle_type_id INT NOT NULL,
    fuel_type_id INT NOT NULL,
    color VARCHAR(50),
    engine_size DECIMAL(3,1),
    horsepower INT,
    transmission ENUM('manual', 'automatic', 'cvt', 'dct') NOT NULL DEFAULT 'automatic',
    drivetrain ENUM('fwd', 'rwd', 'awd', '4wd') NOT NULL DEFAULT 'fwd',
    msrp DECIMAL(12,2),
    status ENUM('available', 'sold', 'reserved', 'discontinued') NOT NULL DEFAULT 'available',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP NULL,
    CONSTRAINT fk_vehicles_manufacturer FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE RESTRICT,
    CONSTRAINT fk_vehicles_type FOREIGN KEY (vehicle_type_id) REFERENCES vehicle_types(id) ON DELETE RESTRICT,
    CONSTRAINT fk_vehicles_fuel FOREIGN KEY (fuel_type_id) REFERENCES fuel_types(id) ON DELETE RESTRICT,
    INDEX idx_vehicles_manufacturer (manufacturer_id),
    INDEX idx_vehicles_year (year),
    INDEX idx_vehicles_status (status),
    INDEX idx_vehicles_deleted_at (deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- CUSTOMER TABLES
CREATE TABLE customers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    phone VARCHAR(20),
    address VARCHAR(255),
    city VARCHAR(100),
    state VARCHAR(50),
    zip_code VARCHAR(20),
    driver_license VARCHAR(50),
    date_of_birth DATE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP NULL,
    INDEX idx_customers_email (email),
    INDEX idx_customers_deleted_at (deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- DEALERSHIP TABLES
CREATE TABLE dealerships (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    address VARCHAR(255) NOT NULL,
    city VARCHAR(100) NOT NULL,
    state VARCHAR(50) NOT NULL,
    zip_code VARCHAR(20) NOT NULL,
    phone VARCHAR(20),
    email VARCHAR(255),
    manager_name VARCHAR(200),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE employees (
    id INT AUTO_INCREMENT PRIMARY KEY,
    dealership_id INT NOT NULL,
    employee_number VARCHAR(20) NOT NULL UNIQUE,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    phone VARCHAR(20),
    role ENUM('sales', 'service', 'manager', 'finance', 'admin') NOT NULL DEFAULT 'sales',
    hire_date DATE NOT NULL,
    commission_rate DECIMAL(4,2) DEFAULT 0.00,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_employees_dealership FOREIGN KEY (dealership_id) REFERENCES dealerships(id) ON DELETE CASCADE,
    INDEX idx_employees_dealership (dealership_id),
    INDEX idx_employees_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- INVENTORY TABLE
CREATE TABLE inventory (
    id INT AUTO_INCREMENT PRIMARY KEY,
    vehicle_id INT NOT NULL,
    dealership_id INT NOT NULL,
    stock_number VARCHAR(20) NOT NULL UNIQUE,
    lot_location VARCHAR(50),
    days_in_stock INT NOT NULL DEFAULT 0,
    asking_price DECIMAL(12,2) NOT NULL,
    invoice_price DECIMAL(12,2),
    acquired_date DATE NOT NULL,
    condition_grade ENUM('new', 'certified', 'excellent', 'good', 'fair') NOT NULL DEFAULT 'new',
    mileage INT NOT NULL DEFAULT 0,
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_inventory_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE,
    CONSTRAINT fk_inventory_dealership FOREIGN KEY (dealership_id) REFERENCES dealerships(id) ON DELETE CASCADE,
    INDEX idx_inventory_dealership (dealership_id),
    INDEX idx_inventory_condition (condition_grade)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- SALES TABLES
CREATE TABLE sales (
    id INT AUTO_INCREMENT PRIMARY KEY,
    inventory_id INT NOT NULL,
    customer_id INT NOT NULL,
    employee_id INT NOT NULL,
    sale_date DATE NOT NULL,
    sale_price DECIMAL(12,2) NOT NULL,
    trade_in_value DECIMAL(12,2) DEFAULT 0.00,
    down_payment DECIMAL(12,2) DEFAULT 0.00,
    financing_amount DECIMAL(12,2) DEFAULT 0.00,
    payment_method ENUM('cash', 'finance', 'lease') NOT NULL DEFAULT 'finance',
    status ENUM('pending', 'completed', 'cancelled') NOT NULL DEFAULT 'pending',
    notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_sales_inventory FOREIGN KEY (inventory_id) REFERENCES inventory(id) ON DELETE RESTRICT,
    CONSTRAINT fk_sales_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE RESTRICT,
    CONSTRAINT fk_sales_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE RESTRICT,
    INDEX idx_sales_customer (customer_id),
    INDEX idx_sales_employee (employee_id),
    INDEX idx_sales_date (sale_date),
    INDEX idx_sales_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- SERVICE TABLES
CREATE TABLE service_types (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    estimated_hours DECIMAL(4,2),
    base_price DECIMAL(10,2)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE service_records (
    id INT AUTO_INCREMENT PRIMARY KEY,
    vehicle_id INT NOT NULL,
    customer_id INT NOT NULL,
    dealership_id INT NOT NULL,
    service_advisor_id INT,
    service_date DATE NOT NULL,
    mileage_at_service INT NOT NULL,
    total_cost DECIMAL(10,2) NOT NULL,
    labor_cost DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    parts_cost DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    status ENUM('scheduled', 'in_progress', 'completed', 'cancelled') NOT NULL DEFAULT 'scheduled',
    notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_service_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE,
    CONSTRAINT fk_service_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
    CONSTRAINT fk_service_dealership FOREIGN KEY (dealership_id) REFERENCES dealerships(id) ON DELETE CASCADE,
    CONSTRAINT fk_service_advisor FOREIGN KEY (service_advisor_id) REFERENCES employees(id) ON DELETE SET NULL,
    INDEX idx_service_vehicle (vehicle_id),
    INDEX idx_service_customer (customer_id),
    INDEX idx_service_date (service_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE service_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    service_record_id INT NOT NULL,
    service_type_id INT NOT NULL,
    quantity INT NOT NULL DEFAULT 1,
    unit_price DECIMAL(10,2) NOT NULL,
    total_price DECIMAL(10,2) NOT NULL,
    notes TEXT,
    CONSTRAINT fk_items_record FOREIGN KEY (service_record_id) REFERENCES service_records(id) ON DELETE CASCADE,
    CONSTRAINT fk_items_type FOREIGN KEY (service_type_id) REFERENCES service_types(id) ON DELETE RESTRICT,
    INDEX idx_items_record (service_record_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- JUNCTION TABLES
CREATE TABLE vehicle_features (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    category ENUM('safety', 'comfort', 'technology', 'performance', 'exterior', 'interior') NOT NULL,
    description TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vehicle_feature_assignments (
    vehicle_id INT NOT NULL,
    feature_id INT NOT NULL,
    PRIMARY KEY (vehicle_id, feature_id),
    CONSTRAINT fk_vfa_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE,
    CONSTRAINT fk_vfa_feature FOREIGN KEY (feature_id) REFERENCES vehicle_features(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE manufacturer_dealerships (
    manufacturer_id INT NOT NULL,
    dealership_id INT NOT NULL,
    is_authorized BOOLEAN NOT NULL DEFAULT TRUE,
    contract_start_date DATE,
    contract_end_date DATE,
    PRIMARY KEY (manufacturer_id, dealership_id),
    CONSTRAINT fk_md_manufacturer FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE CASCADE,
    CONSTRAINT fk_md_dealership FOREIGN KEY (dealership_id) REFERENCES dealerships(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- CONFIGURATION TABLES
CREATE TABLE settings (
    `key` VARCHAR(100) PRIMARY KEY,
    value TEXT NOT NULL,
    description TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE feature_flags (
    name VARCHAR(100) PRIMARY KEY,
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    description TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- AUDIT TABLES
CREATE TABLE audit_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    entity_type VARCHAR(50) NOT NULL,
    entity_id INT NOT NULL,
    action ENUM('CREATE', 'UPDATE', 'DELETE') NOT NULL,
    old_values JSON,
    new_values JSON,
    created_by INT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_audit_logs_entity (entity_type, entity_id),
    INDEX idx_audit_logs_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE activity_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    employee_id INT,
    customer_id INT,
    activity_type VARCHAR(50) NOT NULL,
    metadata JSON,
    ip_address VARCHAR(45),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_activity_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE SET NULL,
    CONSTRAINT fk_activity_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL,
    INDEX idx_activity_employee (employee_id),
    INDEX idx_activity_customer (customer_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- VIEWS
-- ============================================================================

-- Active inventory view: Available vehicles in stock
CREATE VIEW available_inventory AS
SELECT
    i.id,
    i.stock_number,
    m.name AS manufacturer,
    v.model,
    v.year,
    v.color,
    vt.name AS vehicle_type,
    ft.name AS fuel_type,
    i.mileage,
    i.asking_price,
    i.condition_grade,
    d.name AS dealership,
    d.city AS location
FROM inventory i
JOIN vehicles v ON i.vehicle_id = v.id
JOIN manufacturers m ON v.manufacturer_id = m.id
JOIN vehicle_types vt ON v.vehicle_type_id = vt.id
JOIN fuel_types ft ON v.fuel_type_id = ft.id
JOIN dealerships d ON i.dealership_id = d.id
WHERE v.status = 'available' AND v.deleted_at IS NULL;

-- Sales summary view: Sales with full details
CREATE VIEW sales_summary AS
SELECT
    s.id,
    s.sale_date,
    CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
    m.name AS manufacturer,
    v.model,
    v.year,
    s.sale_price,
    s.payment_method,
    CONCAT(e.first_name, ' ', e.last_name) AS salesperson,
    d.name AS dealership,
    s.status
FROM sales s
JOIN inventory i ON s.inventory_id = i.id
JOIN vehicles v ON i.vehicle_id = v.id
JOIN manufacturers m ON v.manufacturer_id = m.id
JOIN customers c ON s.customer_id = c.id
JOIN employees e ON s.employee_id = e.id
JOIN dealerships d ON i.dealership_id = d.id;

-- Vehicle details view: Full vehicle specs
CREATE VIEW vehicle_details AS
SELECT
    v.id,
    v.vin,
    m.name AS manufacturer,
    v.model,
    v.year,
    vt.name AS vehicle_type,
    ft.name AS fuel_type,
    v.color,
    v.engine_size,
    v.horsepower,
    v.transmission,
    v.drivetrain,
    v.msrp,
    v.status,
    v.created_at
FROM vehicles v
JOIN manufacturers m ON v.manufacturer_id = m.id
JOIN vehicle_types vt ON v.vehicle_type_id = vt.id
JOIN fuel_types ft ON v.fuel_type_id = ft.id
WHERE v.deleted_at IS NULL;

-- Service history view: Customer service records
CREATE VIEW service_history AS
SELECT
    sr.id,
    sr.service_date,
    CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
    m.name AS manufacturer,
    v.model,
    v.year,
    sr.mileage_at_service,
    sr.total_cost,
    sr.status,
    d.name AS dealership
FROM service_records sr
JOIN vehicles v ON sr.vehicle_id = v.id
JOIN manufacturers m ON v.manufacturer_id = m.id
JOIN customers c ON sr.customer_id = c.id
JOIN dealerships d ON sr.dealership_id = d.id;

-- Employee performance view: Sales metrics
CREATE VIEW employee_performance AS
SELECT
    e.id AS employee_id,
    CONCAT(e.first_name, ' ', e.last_name) AS employee_name,
    e.role,
    d.name AS dealership,
    COUNT(s.id) AS total_sales,
    COALESCE(SUM(s.sale_price), 0) AS total_revenue,
    COALESCE(AVG(s.sale_price), 0) AS avg_sale_price
FROM employees e
JOIN dealerships d ON e.dealership_id = d.id
LEFT JOIN sales s ON e.id = s.employee_id AND s.status = 'completed'
WHERE e.is_active = TRUE
GROUP BY e.id, e.first_name, e.last_name, e.role, d.name;

-- Inventory aging view: Days vehicles have been in stock
CREATE VIEW inventory_aging AS
SELECT
    i.stock_number,
    m.name AS manufacturer,
    v.model,
    v.year,
    i.days_in_stock,
    i.asking_price,
    CASE
        WHEN i.days_in_stock <= 30 THEN 'Fresh'
        WHEN i.days_in_stock <= 60 THEN 'Moderate'
        WHEN i.days_in_stock <= 90 THEN 'Aging'
        ELSE 'Stale'
    END AS age_category,
    d.name AS dealership
FROM inventory i
JOIN vehicles v ON i.vehicle_id = v.id
JOIN manufacturers m ON v.manufacturer_id = m.id
JOIN dealerships d ON i.dealership_id = d.id
WHERE v.status = 'available';

-- ============================================================================
-- SAMPLE DATA
-- ============================================================================

-- Manufacturers
INSERT INTO manufacturers (name, country, founded_year, headquarters, website, is_active) VALUES
('Toyota', 'Japan', 1937, 'Toyota City, Japan', 'https://toyota.com', TRUE),
('Ford', 'USA', 1903, 'Dearborn, Michigan', 'https://ford.com', TRUE),
('BMW', 'Germany', 1916, 'Munich, Germany', 'https://bmw.com', TRUE),
('Honda', 'Japan', 1948, 'Tokyo, Japan', 'https://honda.com', TRUE),
('Tesla', 'USA', 2003, 'Austin, Texas', 'https://tesla.com', TRUE),
('Mercedes-Benz', 'Germany', 1926, 'Stuttgart, Germany', 'https://mercedes-benz.com', TRUE),
('Chevrolet', 'USA', 1911, 'Detroit, Michigan', 'https://chevrolet.com', TRUE),
('Audi', 'Germany', 1909, 'Ingolstadt, Germany', 'https://audi.com', TRUE),
('Nissan', 'Japan', 1933, 'Yokohama, Japan', 'https://nissan.com', TRUE),
('Hyundai', 'South Korea', 1967, 'Seoul, South Korea', 'https://hyundai.com', TRUE);

-- Vehicle Types
INSERT INTO vehicle_types (name, description, category) VALUES
('Sedan', 'Four-door passenger car with separate trunk', 'passenger'),
('SUV', 'Sport Utility Vehicle with raised ground clearance', 'passenger'),
('Truck', 'Pickup truck with open cargo bed', 'commercial'),
('Coupe', 'Two-door passenger car', 'passenger'),
('Hatchback', 'Car with rear door that swings upward', 'passenger'),
('Convertible', 'Car with retractable roof', 'passenger'),
('Van', 'Large enclosed vehicle for cargo or passengers', 'commercial'),
('Sports Car', 'High-performance two-seater', 'passenger'),
('Crossover', 'Compact SUV built on car platform', 'passenger'),
('Electric', 'Battery electric vehicle', 'passenger');

-- Fuel Types
INSERT INTO fuel_types (name, description, is_electric) VALUES
('Gasoline', 'Regular unleaded gasoline', FALSE),
('Diesel', 'Diesel fuel', FALSE),
('Hybrid', 'Gasoline-electric hybrid', FALSE),
('Electric', 'Battery electric', TRUE),
('Plug-in Hybrid', 'Plug-in hybrid electric', FALSE),
('Flex Fuel', 'E85 capable', FALSE);

-- Vehicle Features
INSERT INTO vehicle_features (name, category, description) VALUES
('Adaptive Cruise Control', 'safety', 'Automatically adjusts speed to maintain safe distance'),
('Lane Departure Warning', 'safety', 'Alerts driver when leaving lane'),
('Blind Spot Monitor', 'safety', 'Detects vehicles in blind spots'),
('Leather Seats', 'comfort', 'Premium leather upholstery'),
('Heated Seats', 'comfort', 'Front heated seats'),
('Ventilated Seats', 'comfort', 'Front ventilated seats'),
('Apple CarPlay', 'technology', 'Apple CarPlay integration'),
('Android Auto', 'technology', 'Android Auto integration'),
('Navigation System', 'technology', 'Built-in GPS navigation'),
('Sunroof', 'exterior', 'Panoramic glass sunroof'),
('LED Headlights', 'exterior', 'Full LED headlight system'),
('Alloy Wheels', 'exterior', 'Premium alloy wheel package'),
('Turbo Engine', 'performance', 'Turbocharged engine'),
('Sport Suspension', 'performance', 'Performance tuned suspension'),
('Premium Audio', 'interior', 'Premium sound system');

-- Customers
INSERT INTO customers (email, first_name, last_name, phone, address, city, state, zip_code, driver_license, date_of_birth, is_active) VALUES
('john.doe@email.com', 'John', 'Doe', '555-0101', '123 Main St', 'Austin', 'TX', '78701', 'DL123456', '1985-03-15', TRUE),
('jane.smith@email.com', 'Jane', 'Smith', '555-0102', '456 Oak Ave', 'Dallas', 'TX', '75201', 'DL234567', '1990-07-22', TRUE),
('bob.wilson@email.com', 'Bob', 'Wilson', '555-0103', '789 Pine Rd', 'Houston', 'TX', '77001', 'DL345678', '1978-11-08', TRUE),
('alice.johnson@email.com', 'Alice', 'Johnson', '555-0104', '321 Elm St', 'San Antonio', 'TX', '78201', 'DL456789', '1992-01-30', TRUE),
('charlie.brown@email.com', 'Charlie', 'Brown', '555-0105', '654 Maple Dr', 'Austin', 'TX', '78702', 'DL567890', '1988-09-12', TRUE),
('diana.miller@email.com', 'Diana', 'Miller', '555-0106', '987 Cedar Ln', 'Dallas', 'TX', '75202', 'DL678901', '1995-05-25', TRUE),
('evan.davis@email.com', 'Evan', 'Davis', '555-0107', '147 Birch Way', 'Houston', 'TX', '77002', 'DL789012', '1982-12-03', TRUE);

-- Generate more customers
DELIMITER //
CREATE PROCEDURE generate_customers()
BEGIN
    DECLARE i INT DEFAULT 8;
    WHILE i <= 50 DO
        INSERT INTO customers (email, first_name, last_name, phone, city, state, zip_code, is_active) VALUES
        (CONCAT('customer', i, '@email.com'), CONCAT('Customer', i), CONCAT('Last', i), CONCAT('555-', LPAD(i, 4, '0')),
         ELT((i % 4) + 1, 'Austin', 'Dallas', 'Houston', 'San Antonio'), 'TX',
         CONCAT('7', LPAD(i * 100, 4, '0')), IF(i % 10 = 0, FALSE, TRUE));
        SET i = i + 1;
    END WHILE;
END //
DELIMITER ;

CALL generate_customers();
DROP PROCEDURE generate_customers;

-- Dealerships
INSERT INTO dealerships (name, address, city, state, zip_code, phone, email, manager_name, is_active) VALUES
('Austin Auto Plaza', '1000 Auto Drive', 'Austin', 'TX', '78701', '512-555-0001', 'austin@autodealers.com', 'Michael Scott', TRUE),
('Dallas Motor World', '2000 Motor Blvd', 'Dallas', 'TX', '75201', '214-555-0002', 'dallas@autodealers.com', 'Jim Halpert', TRUE),
('Houston Car Center', '3000 Car Street', 'Houston', 'TX', '77001', '713-555-0003', 'houston@autodealers.com', 'Dwight Schrute', TRUE),
('San Antonio Autos', '4000 Vehicle Pkwy', 'San Antonio', 'TX', '78201', '210-555-0004', 'sanantonio@autodealers.com', 'Pam Beesly', TRUE);

-- Employees
INSERT INTO employees (dealership_id, employee_number, first_name, last_name, email, phone, role, hire_date, commission_rate, is_active) VALUES
(1, 'EMP001', 'Tom', 'Anderson', 'tom.anderson@dealer.com', '512-555-1001', 'sales', '2020-01-15', 2.50, TRUE),
(1, 'EMP002', 'Sarah', 'Parker', 'sarah.parker@dealer.com', '512-555-1002', 'sales', '2021-03-20', 2.25, TRUE),
(1, 'EMP003', 'Mike', 'Chen', 'mike.chen@dealer.com', '512-555-1003', 'service', '2019-06-10', 0.00, TRUE),
(1, 'EMP004', 'Lisa', 'Wong', 'lisa.wong@dealer.com', '512-555-1004', 'manager', '2018-02-01', 1.00, TRUE),
(2, 'EMP005', 'James', 'Taylor', 'james.taylor@dealer.com', '214-555-2001', 'sales', '2020-05-15', 2.50, TRUE),
(2, 'EMP006', 'Emily', 'Davis', 'emily.davis@dealer.com', '214-555-2002', 'sales', '2022-01-10', 2.00, TRUE),
(2, 'EMP007', 'Robert', 'Brown', 'robert.brown@dealer.com', '214-555-2003', 'service', '2019-09-20', 0.00, TRUE),
(2, 'EMP008', 'Amanda', 'White', 'amanda.white@dealer.com', '214-555-2004', 'finance', '2021-07-01', 0.50, TRUE),
(3, 'EMP009', 'David', 'Martinez', 'david.martinez@dealer.com', '713-555-3001', 'sales', '2020-11-01', 2.50, TRUE),
(3, 'EMP010', 'Jennifer', 'Garcia', 'jennifer.garcia@dealer.com', '713-555-3002', 'sales', '2021-04-15', 2.25, TRUE),
(4, 'EMP011', 'Kevin', 'Lee', 'kevin.lee@dealer.com', '210-555-4001', 'sales', '2019-08-01', 2.75, TRUE),
(4, 'EMP012', 'Rachel', 'Kim', 'rachel.kim@dealer.com', '210-555-4002', 'manager', '2017-03-01', 1.25, TRUE);

-- Vehicles
INSERT INTO vehicles (vin, manufacturer_id, model, year, vehicle_type_id, fuel_type_id, color, engine_size, horsepower, transmission, drivetrain, msrp, status) VALUES
('1HGBH41JXMN109186', 4, 'Accord', 2024, 1, 1, 'Silver', 1.5, 192, 'automatic', 'fwd', 28500.00, 'available'),
('2T1BURHE1KC123456', 1, 'Camry', 2024, 1, 3, 'White', 2.5, 203, 'automatic', 'fwd', 32000.00, 'available'),
('WBA8E1C55JA123456', 3, '330i', 2024, 1, 1, 'Black', 2.0, 255, 'automatic', 'rwd', 44500.00, 'available'),
('5YJSA1E26MF123456', 5, 'Model 3', 2024, 10, 4, 'Red', NULL, 283, 'automatic', 'awd', 42990.00, 'available'),
('1FTEW1EP5MFA12345', 2, 'F-150', 2024, 3, 1, 'Blue', 3.5, 400, 'automatic', '4wd', 55000.00, 'available'),
('WVWZZZ3CZWE123456', 8, 'A4', 2024, 1, 1, 'Gray', 2.0, 201, 'automatic', 'awd', 41500.00, 'available'),
('1N4BL4BV5NC123456', 9, 'Altima', 2024, 1, 1, 'White', 2.5, 188, 'cvt', 'fwd', 27000.00, 'available'),
('5NPE24AF2MH123456', 10, 'Sonata', 2024, 1, 3, 'Blue', 2.5, 191, 'automatic', 'fwd', 29500.00, 'available'),
('1G1YY22G965123456', 7, 'Corvette', 2024, 8, 1, 'Yellow', 6.2, 490, 'manual', 'rwd', 65000.00, 'available'),
('WDDWJ4KB4MF123456', 6, 'C300', 2024, 1, 1, 'Silver', 2.0, 255, 'automatic', 'rwd', 47000.00, 'available');

-- Generate more vehicles
DELIMITER //
CREATE PROCEDURE generate_vehicles()
BEGIN
    DECLARE i INT DEFAULT 11;
    DECLARE man_id INT;
    DECLARE vtype_id INT;
    DECLARE fuel_id INT;
    DECLARE color_val VARCHAR(50);
    DECLARE status_val VARCHAR(20);
    WHILE i <= 200 DO
        SET man_id = (i % 10) + 1;
        SET vtype_id = (i % 10) + 1;
        SET fuel_id = (i % 6) + 1;
        SET color_val = ELT((i % 8) + 1, 'White', 'Black', 'Silver', 'Red', 'Blue', 'Gray', 'Green', 'Brown');
        SET status_val = CASE
            WHEN i % 10 = 0 THEN 'sold'
            WHEN i % 15 = 0 THEN 'reserved'
            ELSE 'available'
        END;
        INSERT INTO vehicles (vin, manufacturer_id, model, year, vehicle_type_id, fuel_type_id, color, engine_size, horsepower, transmission, drivetrain, msrp, status) VALUES
        (CONCAT('VIN', LPAD(i, 14, '0')), man_id, CONCAT('Model', i % 20), 2020 + (i % 5), vtype_id, fuel_id, color_val,
         2.0 + (i % 3), 150 + (i * 2), ELT((i % 4) + 1, 'automatic', 'manual', 'cvt', 'dct'),
         ELT((i % 4) + 1, 'fwd', 'rwd', 'awd', '4wd'), 25000 + (i * 100), status_val);
        SET i = i + 1;
    END WHILE;
END //
DELIMITER ;

CALL generate_vehicles();
DROP PROCEDURE generate_vehicles;

-- Vehicle Feature Assignments
INSERT INTO vehicle_feature_assignments (vehicle_id, feature_id)
SELECT v.id, f.id
FROM vehicles v
CROSS JOIN vehicle_features f
WHERE v.id <= 50 AND ((v.id + f.id) % 4 = 0);

-- Manufacturer Dealerships
INSERT INTO manufacturer_dealerships (manufacturer_id, dealership_id, is_authorized, contract_start_date, contract_end_date) VALUES
(1, 1, TRUE, '2020-01-01', '2025-12-31'),
(1, 2, TRUE, '2020-01-01', '2025-12-31'),
(2, 1, TRUE, '2019-06-01', '2024-05-31'),
(2, 3, TRUE, '2020-03-01', '2025-02-28'),
(3, 2, TRUE, '2021-01-01', '2026-12-31'),
(4, 1, TRUE, '2020-01-01', '2025-12-31'),
(4, 4, TRUE, '2019-01-01', '2024-12-31'),
(5, 1, TRUE, '2022-01-01', '2027-12-31'),
(5, 2, TRUE, '2022-01-01', '2027-12-31'),
(6, 2, TRUE, '2020-07-01', '2025-06-30'),
(7, 3, TRUE, '2019-01-01', '2024-12-31'),
(8, 2, TRUE, '2021-04-01', '2026-03-31'),
(9, 4, TRUE, '2020-01-01', '2025-12-31'),
(10, 3, TRUE, '2021-01-01', '2026-12-31');

-- Inventory
INSERT INTO inventory (vehicle_id, dealership_id, stock_number, lot_location, days_in_stock, asking_price, invoice_price, acquired_date, condition_grade, mileage, is_featured) VALUES
(1, 1, 'STK001', 'A-1', 15, 29500.00, 27000.00, '2024-01-01', 'new', 25, TRUE),
(2, 1, 'STK002', 'A-2', 30, 33500.00, 30500.00, '2023-12-15', 'new', 50, TRUE),
(3, 2, 'STK003', 'B-1', 45, 46000.00, 42000.00, '2023-12-01', 'new', 100, FALSE),
(4, 1, 'STK004', 'A-3', 10, 44500.00, 41000.00, '2024-01-05', 'new', 15, TRUE),
(5, 3, 'STK005', 'C-1', 60, 57000.00, 52000.00, '2023-11-15', 'new', 200, FALSE),
(6, 2, 'STK006', 'B-2', 25, 43000.00, 39500.00, '2023-12-20', 'new', 75, FALSE),
(7, 4, 'STK007', 'D-1', 35, 28500.00, 25500.00, '2023-12-10', 'new', 50, FALSE),
(8, 3, 'STK008', 'C-2', 20, 31000.00, 28000.00, '2023-12-25', 'new', 30, TRUE),
(9, 2, 'STK009', 'B-3', 90, 68000.00, 62000.00, '2023-10-15', 'new', 500, TRUE),
(10, 1, 'STK010', 'A-4', 40, 49000.00, 45000.00, '2023-12-05', 'new', 150, FALSE);

-- Generate more inventory
DELIMITER //
CREATE PROCEDURE generate_inventory()
BEGIN
    DECLARE i INT DEFAULT 11;
    DECLARE veh_id INT;
    DECLARE deal_id INT;
    DECLARE cond_val VARCHAR(20);
    WHILE i <= 100 DO
        SET veh_id = i;
        SET deal_id = (i % 4) + 1;
        SET cond_val = ELT((i % 5) + 1, 'new', 'certified', 'excellent', 'good', 'fair');
        INSERT INTO inventory (vehicle_id, dealership_id, stock_number, lot_location, days_in_stock, asking_price, invoice_price, acquired_date, condition_grade, mileage, is_featured) VALUES
        (veh_id, deal_id, CONCAT('STK', LPAD(i, 3, '0')), CONCAT(CHAR(65 + (i % 4)), '-', (i % 10)),
         i % 120, 25000 + (i * 200), 23000 + (i * 180), DATE_SUB(CURDATE(), INTERVAL (i % 120) DAY),
         cond_val, IF(cond_val = 'new', i * 5, 10000 + i * 500), IF(i % 7 = 0, TRUE, FALSE));
        SET i = i + 1;
    END WHILE;
END //
DELIMITER ;

CALL generate_inventory();
DROP PROCEDURE generate_inventory;

-- Service Types
INSERT INTO service_types (name, description, estimated_hours, base_price) VALUES
('Oil Change', 'Standard oil and filter change', 0.5, 49.99),
('Tire Rotation', 'Rotate tires for even wear', 0.5, 29.99),
('Brake Inspection', 'Full brake system inspection', 1.0, 79.99),
('Brake Pad Replacement', 'Replace front or rear brake pads', 2.0, 199.99),
('Transmission Service', 'Transmission fluid flush and filter', 2.5, 249.99),
('Coolant Flush', 'Cooling system flush and refill', 1.5, 129.99),
('Battery Replacement', 'Test and replace battery', 0.5, 149.99),
('Air Filter Replacement', 'Engine and cabin air filter', 0.5, 59.99),
('Wheel Alignment', 'Four-wheel alignment service', 1.0, 99.99),
('Full Inspection', 'Complete vehicle inspection', 2.0, 149.99);

-- Sales
INSERT INTO sales (inventory_id, customer_id, employee_id, sale_date, sale_price, trade_in_value, down_payment, financing_amount, payment_method, status, notes) VALUES
(1, 1, 1, '2024-01-10', 29000.00, 5000.00, 5000.00, 19000.00, 'finance', 'completed', 'Great customer, referred by friend'),
(2, 2, 2, '2024-01-12', 33000.00, 0.00, 10000.00, 23000.00, 'finance', 'completed', NULL),
(3, 3, 5, '2024-01-15', 45500.00, 8000.00, 15000.00, 22500.00, 'finance', 'completed', 'Trade-in was 2019 Accord'),
(4, 4, 1, '2024-01-18', 44000.00, 0.00, 44000.00, 0.00, 'cash', 'completed', 'Cash buyer'),
(5, 5, 9, '2024-01-20', 56000.00, 12000.00, 8000.00, 36000.00, 'finance', 'completed', 'Extended warranty purchased'),
(6, 6, 5, '2024-01-22', 42500.00, 0.00, 5000.00, 37500.00, 'lease', 'completed', '36 month lease'),
(7, 7, 11, '2024-01-25', 28000.00, 3000.00, 3000.00, 22000.00, 'finance', 'pending', 'Waiting for financing approval');

-- Service Records
INSERT INTO service_records (vehicle_id, customer_id, dealership_id, service_advisor_id, service_date, mileage_at_service, total_cost, labor_cost, parts_cost, status, notes) VALUES
(11, 1, 1, 3, '2024-01-05', 15000, 89.98, 40.00, 49.98, 'completed', 'Regular maintenance'),
(12, 2, 1, 3, '2024-01-08', 30000, 329.98, 150.00, 179.98, 'completed', 'Brake service'),
(13, 3, 2, 7, '2024-01-10', 45000, 249.99, 100.00, 149.99, 'completed', 'Transmission flush'),
(14, 4, 1, 3, '2024-01-12', 20000, 79.98, 30.00, 49.98, 'completed', 'Oil change and tire rotation'),
(15, 5, 3, NULL, '2024-01-15', 60000, 449.97, 200.00, 249.97, 'in_progress', 'Full inspection and brake job'),
(16, 1, 1, 3, '2024-01-18', 15500, 59.99, 20.00, 39.99, 'scheduled', 'Air filter replacement');

-- Service Items
INSERT INTO service_items (service_record_id, service_type_id, quantity, unit_price, total_price, notes) VALUES
(1, 1, 1, 49.99, 49.99, NULL),
(1, 2, 1, 29.99, 29.99, NULL),
(2, 3, 1, 79.99, 79.99, 'Inspection showed worn pads'),
(2, 4, 1, 199.99, 199.99, 'Front pads replaced'),
(3, 5, 1, 249.99, 249.99, NULL),
(4, 1, 1, 49.99, 49.99, NULL),
(4, 2, 1, 29.99, 29.99, NULL),
(5, 10, 1, 149.99, 149.99, NULL),
(5, 4, 2, 199.99, 399.98, 'Front and rear'),
(6, 8, 1, 59.99, 59.99, 'Engine air filter only');

-- Settings
INSERT INTO settings (`key`, value, description) VALUES
('dealership_name', 'Texas Auto Group', 'Company name'),
('max_trade_in_age', '15', 'Maximum vehicle age for trade-in acceptance'),
('default_commission_rate', '2.5', 'Default sales commission percentage'),
('service_tax_rate', '8.25', 'Service tax rate percentage'),
('inventory_alert_days', '60', 'Days in stock before inventory alert');

-- Feature Flags
INSERT INTO feature_flags (name, enabled, description) VALUES
('online_sales', TRUE, 'Enable online vehicle purchases'),
('trade_in_estimator', TRUE, 'Enable online trade-in value estimator'),
('service_booking', TRUE, 'Allow online service appointment booking'),
('chat_support', FALSE, 'Enable live chat support');

-- Audit Logs
INSERT INTO audit_logs (entity_type, entity_id, action, old_values, new_values, created_by, created_at) VALUES
('vehicles', 1, 'CREATE', NULL, '{"vin": "1HGBH41JXMN109186", "model": "Accord"}', 1, '2024-01-01 10:00:00'),
('sales', 1, 'CREATE', NULL, '{"customer_id": 1, "sale_price": 29000}', 1, '2024-01-10 14:00:00'),
('sales', 1, 'UPDATE', '{"status": "pending"}', '{"status": "completed"}', 1, '2024-01-10 16:00:00'),
('inventory', 1, 'UPDATE', '{"asking_price": 30000}', '{"asking_price": 29500}', 4, '2024-01-08 11:00:00');

-- Activity Log
INSERT INTO activity_log (employee_id, customer_id, activity_type, metadata, ip_address, created_at) VALUES
(1, 1, 'test_drive', '{"vehicle_id": 1, "duration_minutes": 30}', '192.168.1.100', '2024-01-09 10:00:00'),
(1, 1, 'sale_completed', '{"sale_id": 1}', '192.168.1.100', '2024-01-10 16:00:00'),
(2, 2, 'quote_generated', '{"vehicle_id": 2, "quote_amount": 33000}', '192.168.1.101', '2024-01-11 14:00:00'),
(2, 2, 'sale_completed', '{"sale_id": 2}', '192.168.1.101', '2024-01-12 15:00:00'),
(NULL, 3, 'website_inquiry', '{"vehicle_id": 3, "source": "web"}', '10.0.0.50', '2024-01-14 09:00:00'),
(5, 3, 'test_drive', '{"vehicle_id": 3, "duration_minutes": 45}', '192.168.1.102', '2024-01-15 11:00:00');
