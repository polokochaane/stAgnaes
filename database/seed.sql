USE st_agnes_sdrims;

INSERT IGNORE INTO users (id, full_name, user_number, role, staff_pin) VALUES
(1, 'Ms. Lerato Phiri', 'STF-101', 'STAFF', '1234'),
(2, 'Thabo Mokoena', 'STU-2026-001', 'STUDENT', '');

INSERT IGNORE INTO resources (id, name, category, total_stock, available_stock, condition_status, asset_filename, notes) VALUES
(1, 'HP ProBook Laptops', 'Laptop', 40, 35, 'Good', NULL, 'Computer lab & teacher checkout'),
(2, 'Dell Desktops', 'Desktop', 37, 30, 'Fair', NULL, 'Lab station units'),
(3, 'SolarSPELL Offline Kit', 'Offline Media Kit', 2, 2, 'New', NULL, 'Offline digital library hub'),
(4, 'Math Form C Textbooks', 'Textbook', 50, 42, 'Good', 'mathematics_shinglee_topical.pdf', 'Core curriculum reference'),
(5, 'Chemistry - Shinglee Topical Revision Notes', 'Textbook', 5, 5, 'Good', 'chemistry_shinglee_topical.pdf', 'Subject: Chemistry | Topic 10: Acids & Bases'),
(6, 'Mathematics - Shinglee Topical Revision Notes', 'Textbook', 5, 5, 'Good', 'mathematics_shinglee_topical.pdf', 'Subject: Mathematics | Unit 1.9: Practical Math'),
(7, 'Business Accounting - Frank Wood Vol. 1', 'Textbook', 4, 4, 'Good', 'business_accounting_frank_wood_v1.pdf', 'Subject: Accounting | Ch. 1-2: Equation & Double Entry'),
(8, 'Physics - Core Textbook', 'Textbook', 4, 4, 'Fair', 'physics_textbook.pdf', 'Subject: Physics | Core Mechanics & Waves');

INSERT IGNORE INTO borrow_logs (log_id, resource_id, resource_name, action, user_name, user_number, user_role, staged_file_key, timestamp) VALUES
(1, 1, 'HP ProBook Laptops', 'BORROWED', 'Thabo Mokoena', 'STU-2026-001', 'Student', NULL, 'Initial Seed Record'),
(2, 4, 'Math Form C Textbooks', 'RETURNED', 'Ms. Lerato Phiri', 'STF-101', 'Librarian / Teacher', NULL, 'Initial Seed Record');

INSERT IGNORE INTO study_topics (id, subject, topic_code, title, summary_notes, key_formula_or_rule) VALUES
(1, 'Chemistry', 'Topic 10', 'Acids, Bases & Soil Liming',
 'Strong acids (like HCl) ionise completely in water; weak acids (like ethanoic acid) ionise partially. Acids react with reactive metals to give salt + hydrogen, with carbonates to give salt + water + CO2, and with bases to give salt + water (neutralisation). Acidic soil (low pH) can be treated using slaked lime, Ca(OH)2, or limestone, CaCO3. Mixing slaked lime with ammonium fertiliser releases ammonia gas and wastes nitrogen.',
 'Acid + Base -> Salt + Water | Ca(OH)2 + 2NH4+ -> Ca2+ + 2NH3 + 2H2O'),
(2, 'Mathematics', 'Unit 1.9', 'Hire Purchase & Practical Arithmetic',
 'Hire Purchase total cost = Deposit + (Number of instalments x Instalment amount). Simple interest on principal P at rate R% per year for T years is I = (P x R x T) / 100. Always convert months into years (e.g., 24 months = 2 years) before applying annual interest rates.',
 'Total HP Cost = Deposit + (n x Instalment) | I = (P x R x T) / 100'),
(3, 'Business Accounting', 'Ch. 1-2', 'Accounting Equation & Double Entry',
 'Every transaction affects at least two accounts: one debit entry and an equal credit entry. Assets = Capital + Liabilities. Buying an asset on credit increases both the Asset account and the Payables/Creditors account.',
 'Assets = Capital + Liabilities | Debit Receiver / Asset Increase, Credit Giver / Liability Increase'),
(4, 'Physics', 'Core Mechanics', 'Motion, Speed & Graphs',
 'Average speed equals total distance travelled divided by total time taken. On a distance-time graph, a straight sloping line shows constant speed and a horizontal line shows the object is stationary.',
 'Speed = Distance / Time | Gradient (Distance-Time) = Speed');

INSERT IGNORE INTO practical_quizzes (id, topic_id, question, option_a, option_b, option_c, option_d, correct_option, explanation) VALUES
(1, 1, 'A farmer adds calcium hydroxide to acidic soil and also mixes in an ammonium fertiliser. What happens?',
 'The fertiliser becomes stronger', 'Ammonia gas is displaced and lost', 'Hydrogen gas is produced', 'Soil pH drops below 2', 'B',
 'Alkalis like Ca(OH)2 react with ammonium salts to liberate ammonia gas (NH3), reducing soil nitrogen.'),
(2, 2, 'An item costs M 2,000 cash. A buyer pays M 400 deposit and 12 monthly instalments of M 150. What is the total hire purchase cost?',
 'M 1,800', 'M 2,000', 'M 2,200', 'M 2,400', 'C',
 '12 x M 150 = M 1,800 in instalments; M 400 deposit + M 1,800 = M 2,200 total hire purchase cost.'),
(3, 3, 'A business buys office equipment on credit from Lerato Suppliers for M 1,500. How is this recorded?',
 'Debit Equipment M 1,500; Credit Lerato Suppliers M 1,500', 'Debit Lerato Suppliers M 1,500; Credit Equipment M 1,500', 'Debit Cash M 1,500; Credit Equipment M 1,500', 'Debit Capital M 1,500; Credit Equipment M 1,500', 'A',
 'Equipment (an asset) increases -> Debit Equipment; amount owed to Lerato Suppliers (a liability) increases -> Credit Lerato Suppliers.'),
(4, 4, 'A learner walks 120 m in 60 seconds. What is their average speed?',
 '0.5 m/s', '2.0 m/s', '7,200 m/s', '180 m/s', 'B',
 'Speed = Distance / Time = 120 m / 60 s = 2.0 m/s.');