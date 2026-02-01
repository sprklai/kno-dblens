-- MySQL SSH Test Vehicle Database Schema
-- Comprehensive schema matching the main init.sql for consistency

-- ============================================================================
-- CORE TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS manufacturers (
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

CREATE TABLE IF NOT EXISTS vehicle_types (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    description TEXT,
    category ENUM('passenger', 'commercial', 'motorcycle', 'heavy') NOT NULL DEFAULT 'passenger'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS fuel_types (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    description TEXT,
    is_electric BOOLEAN NOT NULL DEFAULT FALSE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vehicles (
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

-- ============================================================================
-- CUSTOMER TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS customers (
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

-- ============================================================================
-- DEALERSHIP TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS dealerships (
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

CREATE TABLE IF NOT EXISTS employees (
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

-- ============================================================================
-- INVENTORY TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS inventory (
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

-- ============================================================================
-- SALES TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS sales (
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

-- ============================================================================
-- SERVICE TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS service_types (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    estimated_hours DECIMAL(4,2),
    base_price DECIMAL(10,2)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS service_records (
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

CREATE TABLE IF NOT EXISTS service_items (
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

-- ============================================================================
-- JUNCTION TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS vehicle_features (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    category ENUM('safety', 'comfort', 'technology', 'performance', 'exterior', 'interior') NOT NULL,
    description TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vehicle_feature_assignments (
    vehicle_id INT NOT NULL,
    feature_id INT NOT NULL,
    PRIMARY KEY (vehicle_id, feature_id),
    CONSTRAINT fk_vfa_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE,
    CONSTRAINT fk_vfa_feature FOREIGN KEY (feature_id) REFERENCES vehicle_features(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS manufacturer_dealerships (
    manufacturer_id INT NOT NULL,
    dealership_id INT NOT NULL,
    is_authorized BOOLEAN NOT NULL DEFAULT TRUE,
    contract_start_date DATE,
    contract_end_date DATE,
    PRIMARY KEY (manufacturer_id, dealership_id),
    CONSTRAINT fk_md_manufacturer FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE CASCADE,
    CONSTRAINT fk_md_dealership FOREIGN KEY (dealership_id) REFERENCES dealerships(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- CONFIGURATION TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS settings (
    `key` VARCHAR(100) PRIMARY KEY,
    value TEXT NOT NULL,
    description TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS feature_flags (
    name VARCHAR(100) PRIMARY KEY,
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    description TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- AUDIT TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS audit_logs (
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

CREATE TABLE IF NOT EXISTS activity_log (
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

-- Active inventory view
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

-- Sales summary view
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

-- Vehicle details view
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

-- Service history view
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

-- Employee performance view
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

-- Inventory aging view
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
('Honda', 'Japan', 1948, 'Tokyo, Japan', 'https://honda.com', TRUE);

-- Vehicle Types
INSERT INTO vehicle_types (name, description, category) VALUES
('Sedan', 'Four-door passenger car with separate trunk', 'passenger'),
('SUV', 'Sport Utility Vehicle with raised ground clearance', 'passenger'),
('Truck', 'Pickup truck with open cargo bed', 'commercial');

-- Fuel Types
INSERT INTO fuel_types (name, description, is_electric) VALUES
('Gasoline', 'Regular unleaded gasoline', FALSE),
('Hybrid', 'Gasoline-electric hybrid', FALSE),
('Electric', 'Battery electric', TRUE);

-- Vehicle Features
INSERT INTO vehicle_features (name, category, description) VALUES
('Adaptive Cruise Control', 'safety', 'Automatically adjusts speed'),
('Leather Seats', 'comfort', 'Premium leather upholstery'),
('Apple CarPlay', 'technology', 'Apple CarPlay integration');

-- Customers
INSERT INTO customers (email, first_name, last_name, phone, address, city, state, zip_code, driver_license, date_of_birth, is_active) VALUES
('john.doe@email.com', 'John', 'Doe', '555-0101', '123 Main St', 'Austin', 'TX', '78701', 'DL123456', '1985-03-15', TRUE),
('jane.smith@email.com', 'Jane', 'Smith', '555-0102', '456 Oak Ave', 'Dallas', 'TX', '75201', 'DL234567', '1990-07-22', TRUE),
('bob.wilson@email.com', 'Bob', 'Wilson', '555-0103', '789 Pine Rd', 'Houston', 'TX', '77001', 'DL345678', '1978-11-08', TRUE),
('deleted@email.com', 'Deleted', 'User', '555-0104', '000 Gone St', 'Austin', 'TX', '78702', 'DL999999', '1975-01-01', FALSE);

-- Dealerships
INSERT INTO dealerships (name, address, city, state, zip_code, phone, email, manager_name, is_active) VALUES
('Austin Auto Plaza', '1000 Auto Drive', 'Austin', 'TX', '78701', '512-555-0001', 'austin@autodealers.com', 'Michael Scott', TRUE),
('Dallas Motor World', '2000 Motor Blvd', 'Dallas', 'TX', '75201', '214-555-0002', 'dallas@autodealers.com', 'Jim Halpert', TRUE);

-- Employees
INSERT INTO employees (dealership_id, employee_number, first_name, last_name, email, phone, role, hire_date, commission_rate, is_active) VALUES
(1, 'EMP001', 'Tom', 'Anderson', 'tom.anderson@dealer.com', '512-555-1001', 'sales', '2020-01-15', 2.50, TRUE),
(1, 'EMP002', 'Sarah', 'Parker', 'sarah.parker@dealer.com', '512-555-1002', 'service', '2021-03-20', 0.00, TRUE),
(2, 'EMP003', 'James', 'Taylor', 'james.taylor@dealer.com', '214-555-2001', 'sales', '2020-05-15', 2.50, TRUE);

-- Vehicles
INSERT INTO vehicles (vin, manufacturer_id, model, year, vehicle_type_id, fuel_type_id, color, engine_size, horsepower, transmission, drivetrain, msrp, status) VALUES
('1HGBH41JXMN109186', 4, 'Accord', 2024, 1, 1, 'Silver', 1.5, 192, 'automatic', 'fwd', 28500.00, 'available'),
('2T1BURHE1KC123456', 1, 'Camry', 2024, 1, 2, 'White', 2.5, 203, 'automatic', 'fwd', 32000.00, 'available'),
('WBA8E1C55JA123456', 3, '330i', 2024, 1, 1, 'Black', 2.0, 255, 'automatic', 'rwd', 44500.00, 'available'),
('1FTEW1EP5MFA12345', 2, 'F-150', 2024, 3, 1, 'Blue', 3.5, 400, 'automatic', '4wd', 55000.00, 'sold');

-- Vehicle Feature Assignments
INSERT INTO vehicle_feature_assignments (vehicle_id, feature_id) VALUES
(1, 1), (1, 2),
(2, 1), (2, 3),
(3, 1), (3, 2), (3, 3);

-- Manufacturer Dealerships
INSERT INTO manufacturer_dealerships (manufacturer_id, dealership_id, is_authorized, contract_start_date, contract_end_date) VALUES
(1, 1, TRUE, '2020-01-01', '2025-12-31'),
(2, 1, TRUE, '2019-06-01', '2024-05-31'),
(3, 2, TRUE, '2021-01-01', '2026-12-31'),
(4, 1, TRUE, '2020-01-01', '2025-12-31');

-- Inventory
INSERT INTO inventory (vehicle_id, dealership_id, stock_number, lot_location, days_in_stock, asking_price, invoice_price, acquired_date, condition_grade, mileage, is_featured) VALUES
(1, 1, 'STK001', 'A-1', 15, 29500.00, 27000.00, '2024-01-01', 'new', 25, TRUE),
(2, 1, 'STK002', 'A-2', 30, 33500.00, 30500.00, '2023-12-15', 'new', 50, FALSE),
(3, 2, 'STK003', 'B-1', 45, 46000.00, 42000.00, '2023-12-01', 'new', 100, TRUE),
(4, 1, 'STK004', 'A-3', 60, 57000.00, 52000.00, '2023-11-15', 'certified', 5000, FALSE);

-- Service Types
INSERT INTO service_types (name, description, estimated_hours, base_price) VALUES
('Oil Change', 'Standard oil and filter change', 0.5, 49.99),
('Tire Rotation', 'Rotate tires for even wear', 0.5, 29.99),
('Brake Inspection', 'Full brake system inspection', 1.0, 79.99);

-- Sales
INSERT INTO sales (inventory_id, customer_id, employee_id, sale_date, sale_price, trade_in_value, down_payment, financing_amount, payment_method, status, notes) VALUES
(4, 1, 1, '2024-01-10', 56000.00, 5000.00, 10000.00, 41000.00, 'finance', 'completed', 'Great customer'),
(1, 2, 3, '2024-01-15', 29000.00, 0.00, 29000.00, 0.00, 'cash', 'completed', 'Cash buyer');

-- Service Records
INSERT INTO service_records (vehicle_id, customer_id, dealership_id, service_advisor_id, service_date, mileage_at_service, total_cost, labor_cost, parts_cost, status, notes) VALUES
(1, 1, 1, 2, '2024-01-05', 15000, 89.98, 40.00, 49.98, 'completed', 'Regular maintenance'),
(2, 2, 1, 2, '2024-01-08', 30000, 79.99, 50.00, 29.99, 'completed', 'Brake check');

-- Service Items
INSERT INTO service_items (service_record_id, service_type_id, quantity, unit_price, total_price, notes) VALUES
(1, 1, 1, 49.99, 49.99, NULL),
(1, 2, 1, 29.99, 29.99, NULL),
(2, 3, 1, 79.99, 79.99, 'Brakes look good');

-- Settings
INSERT INTO settings (`key`, value, description) VALUES
('dealership_name', 'Texas Auto Group', 'Company name'),
('service_tax_rate', '8.25', 'Service tax rate percentage');

-- Feature Flags
INSERT INTO feature_flags (name, enabled, description) VALUES
('online_sales', TRUE, 'Enable online vehicle purchases'),
('service_booking', TRUE, 'Allow online service appointment booking');

-- Audit Logs
INSERT INTO audit_logs (entity_type, entity_id, action, old_values, new_values, created_by, created_at) VALUES
('vehicles', 1, 'CREATE', NULL, '{"vin": "1HGBH41JXMN109186", "model": "Accord"}', 1, '2024-01-01 10:00:00'),
('sales', 1, 'CREATE', NULL, '{"customer_id": 1, "sale_price": 56000}', 1, '2024-01-10 14:00:00'),
('sales', 1, 'UPDATE', '{"status": "pending"}', '{"status": "completed"}', 1, '2024-01-10 16:00:00');

-- Activity Log
INSERT INTO activity_log (employee_id, customer_id, activity_type, metadata, ip_address, created_at) VALUES
(1, 1, 'test_drive', '{"vehicle_id": 4, "duration_minutes": 30}', '192.168.1.100', '2024-01-09 10:00:00'),
(1, 1, 'sale_completed', '{"sale_id": 1}', '192.168.1.100', '2024-01-10 16:00:00'),
(3, 2, 'sale_completed', '{"sale_id": 2}', '192.168.1.101', '2024-01-15 15:00:00');
