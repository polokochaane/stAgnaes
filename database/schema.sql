CREATE DATABASE IF NOT EXISTS st_agnes_sdrims CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE st_agnes_sdrims;

CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    user_number VARCHAR(60) NOT NULL UNIQUE,
    role ENUM('STAFF', 'STUDENT') NOT NULL DEFAULT 'STUDENT',
    staff_pin VARCHAR(20) NOT NULL DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS resources (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(180) NOT NULL,
    category VARCHAR(80) NOT NULL,
    total_stock INT NOT NULL DEFAULT 1,
    available_stock INT NOT NULL DEFAULT 1,
    condition_status VARCHAR(50) NOT NULL DEFAULT 'Good',
    asset_filename VARCHAR(180) DEFAULT NULL,
    notes TEXT
);

CREATE TABLE IF NOT EXISTS borrow_logs (
    log_id INT AUTO_INCREMENT PRIMARY KEY,
    resource_id INT NOT NULL,
    resource_name VARCHAR(180) NOT NULL,
    action ENUM('BORROWED', 'RETURNED') NOT NULL,
    user_name VARCHAR(120) NOT NULL,
    user_number VARCHAR(60) NOT NULL,
    user_role VARCHAR(40) NOT NULL,
    staged_file_key VARCHAR(255) DEFAULT NULL,
    timestamp VARCHAR(50) NOT NULL,
    INDEX idx_borrow_resource_user (resource_id, user_number, log_id),
    CONSTRAINT fk_borrow_resource FOREIGN KEY (resource_id) REFERENCES resources(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS study_topics (
    id INT AUTO_INCREMENT PRIMARY KEY,
    subject VARCHAR(80) NOT NULL,
    topic_code VARCHAR(40) NOT NULL,
    title VARCHAR(180) NOT NULL,
    summary_notes TEXT NOT NULL,
    key_formula_or_rule VARCHAR(255) NOT NULL
);

CREATE TABLE IF NOT EXISTS practical_quizzes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    topic_id INT NOT NULL,
    question TEXT NOT NULL,
    option_a VARCHAR(255) NOT NULL,
    option_b VARCHAR(255) NOT NULL,
    option_c VARCHAR(255) NOT NULL,
    option_d VARCHAR(255) NOT NULL,
    correct_option ENUM('A', 'B', 'C', 'D') NOT NULL,
    explanation TEXT NOT NULL,
    CONSTRAINT fk_quiz_topic FOREIGN KEY (topic_id) REFERENCES study_topics(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS quiz_results (
    id INT AUTO_INCREMENT PRIMARY KEY,
    topic_id INT NOT NULL,
    topic_title VARCHAR(180) NOT NULL,
    student_number VARCHAR(60) NOT NULL,
    score INT NOT NULL,
    total_questions INT NOT NULL,
    timestamp VARCHAR(50) NOT NULL,
    CONSTRAINT fk_result_topic FOREIGN KEY (topic_id) REFERENCES study_topics(id) ON DELETE CASCADE
);