-- ==============================================================================
-- Phase 3 Seed: Simulated ITS Student Organization Recruitments (DEMO DATA)
-- ==============================================================================
-- Prerequisites:
--   1. Migrations phase1, phase2, phase3 (and 20261209000000_phase3_demo_flag) applied.
--   2. Phase 2 seed (phase2_its_organizations.sql) applied so target ITS
--      organizations exist in public.organizations with verification_status = 'verified'.
--   3. At least one user exists in auth.users (used as created_by).
--
-- IMPORTANT:
--   - All records seeded here have is_demo = TRUE and are DEMONSTRATION DATA ONLY,
--     not official recruitment announcements from the respective organizations.
--   - Status distribution (14 records total):
--       * 5 Open       (published, open_at < NOW() < close_at)
--       * 3 Upcoming   (published, NOW() < open_at < close_at)
--       * 3 In Progress(published, close_at < NOW(), results_published_at IS NULL)
--       * 3 Closed     (closed, close_at < NOW(), results_published_at IS NOT NULL)
--   - Idempotent: uses deterministic UUIDs for recruitment_periods and checks
--     existing divisions/positions/stages/requirements/questions before inserting.
--   - Preserves all existing applications and user-generated records.
-- ==============================================================================

ALTER TABLE public.recruitment_periods
  ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
DECLARE
  v_seed_user_id UUID;
  v_org_id UUID;
  v_period_id UUID;
  v_div_id UUID;

  -- Helper to ensure an organization division exists and return its ID
  -- (Implemented inline via reusable queries per org)
BEGIN
  SELECT id INTO v_seed_user_id FROM auth.users ORDER BY created_at ASC LIMIT 1;
  IF v_seed_user_id IS NULL THEN
    RAISE EXCEPTION 'No user found in auth.users. Create at least one user in Supabase Auth before running this seed.';
  END IF;

  -- ============================================================================
  -- 1. OPEN: Open Recruitment Staff BEM ITS (bem-its)
  -- ============================================================================
  SELECT id INTO v_org_id FROM public.organizations WHERE slug = 'bem-its' LIMIT 1;
  IF v_org_id IS NOT NULL THEN
    v_period_id := '30000000-0000-4000-8000-000000000001';
    INSERT INTO public.recruitment_periods (
      id, organization_id, title, description, banner_url,
      selection_timeline, application_instructions, faqs, allow_multiple_positions,
      registration_open_at, registration_close_at, recruitment_status, published_at,
      is_demo, created_by
    ) VALUES (
      v_period_id, v_org_id,
      'Open Recruitment Staff BEM ITS 2027',
      'Program simulasi rekrutmen staf muda dan staf ahli Badan Eksekutif Mahasiswa (BEM) ITS untuk berkolaborasi dalam pergerakan mahasiswa, pengembangan kapasitas SDM, serta pengelolaan program kerja strategis tingkat institut.' || E'\n\nManfaat bergabung: jejaring lintas fakultas, pelatihan kepemimpinan dan manajemen proyek, serta sertifikat kepengurusan KM ITS.',
      '/logos/its-official.png',
      'Pendaftaran Online -> Seleksi Administrasi -> Focus Group Discussion (FGD) -> Wawancara Akhir -> Pengumuman',
      '1. Lengkapi profil mahasiswa di platform.\n2. Pilih maksimal 2 kementerian/biro yang paling sesuai dengan minat Anda.\n3. Unggah CV terbaru (PDF) dan jawab seluruh pertanyaan esai dengan jujur.',
      '[{"question":"Apakah mahasiswa semester 2 boleh mendaftar?","answer":"Ya, mahasiswa aktif S1/D4 ITS semester 2 hingga 6 diperbolehkan mendaftar pada simulasi rekrutmen ini."},{"question":"Apakah boleh memilih lebih dari satu posisi?","answer":"Diperbolehkan memilih maksimal 2 posisi sesuai minat dan kompetensi."}]'::jsonb,
      TRUE,
      NOW() - INTERVAL '7 days', NOW() + INTERVAL '18 days', 'published', NOW() - INTERVAL '7 days',
      TRUE, v_seed_user_id
    ) ON CONFLICT (id) DO NOTHING;

    -- Divisions & Positions
    INSERT INTO public.organization_divisions (organization_id, name, slug, description, sort_order)
    VALUES (v_org_id, 'Kementerian Pengembangan SDM', 'kementerian-pengembangan-sdm', 'Fokus pada kaderisasi dan pengembangan kapasitas mahasiswa ITS.', 1)
    ON CONFLICT (organization_id, slug) DO NOTHING;
    SELECT id INTO v_div_id FROM public.organization_divisions WHERE organization_id = v_org_id AND slug = 'kementerian-pengembangan-sdm' LIMIT 1;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_positions WHERE recruitment_period_id = v_period_id AND title = 'Staf Pengembangan Sumber Daya Mahasiswa (PSDM)') THEN
      INSERT INTO public.recruitment_positions (recruitment_period_id, division_id, title, description, requirements, quota)
      VALUES (
        v_period_id, v_div_id,
        'Staf Pengembangan Sumber Daya Mahasiswa (PSDM)',
        'Divisi: Kementerian Pengembangan SDM. Bertanggung jawab merancang kurikulum pelatihan kepemimpinan, memfasilitasi LKMM tingkat institut, serta memetakan kebutuhan pengembangan soft skills mahasiswa. Komitmen waktu: 6–8 jam/minggu.',
        'Mahasiswa aktif ITS min. semester 2; memiliki minat pada bidang HR/kaderisasi; komunikatif dan mampu memfasilitasi forum kelompok.',
        10
      );
    END IF;

    INSERT INTO public.organization_divisions (organization_id, name, slug, description, sort_order)
    VALUES (v_org_id, 'Kementerian Kajian dan Aksi Strategis', 'kementerian-kajian-dan-aksi-strategis', 'Mengkaji isu kebijakan publik, sosial-politik, dan advokasi kampus.', 2)
    ON CONFLICT (organization_id, slug) DO NOTHING;
    SELECT id INTO v_div_id FROM public.organization_divisions WHERE organization_id = v_org_id AND slug = 'kementerian-kajian-dan-aksi-strategis' LIMIT 1;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_positions WHERE recruitment_period_id = v_period_id AND title = 'Staf Kajian Kebijakan Publik') THEN
      INSERT INTO public.recruitment_positions (recruitment_period_id, division_id, title, description, requirements, quota)
      VALUES (
        v_period_id, v_div_id,
        'Staf Kajian Kebijakan Publik',
        'Divisi: Kementerian Kajian dan Aksi Strategis. Menyusun naskah kebijakan (policy brief), melakukan riset literatur isu sosial-ekonomi, dan menginisiasi diskusi publik bersama pemangku kepentingan. Komitmen waktu: 5–7 jam/minggu.',
        'Terbiasa menulis esai atau riset kebijakan; berpikir kritis dan analitis; mampu bekerja berbasis data dan tenggat waktu.',
        8
      );
    END IF;

    INSERT INTO public.organization_divisions (organization_id, name, slug, description, sort_order)
    VALUES (v_org_id, 'Biro Media dan Informasi', 'biro-media-dan-informasi', 'Mengelola komunikasi visual, branding, dan kanal publikasi resmi.', 3)
    ON CONFLICT (organization_id, slug) DO NOTHING;
    SELECT id INTO v_div_id FROM public.organization_divisions WHERE organization_id = v_org_id AND slug = 'biro-media-dan-informasi' LIMIT 1;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_positions WHERE recruitment_period_id = v_period_id AND title = 'Staf Desain Grafis & Branding') THEN
      INSERT INTO public.recruitment_positions (recruitment_period_id, division_id, title, description, requirements, quota)
      VALUES (
        v_period_id, v_div_id,
        'Staf Desain Grafis & Branding',
        'Divisi: Biro Media dan Informasi. Memproduksi aset visual kampanye digital, infografis kajian, dan dokumentasi kegiatan kabinet. Komitmen waktu: 5–8 jam/minggu.',
        'Menguasai Figma, Adobe Illustrator, atau Photoshop; melampirkan tautan portofolio desain; peka terhadap konsistensi identitas visual.',
        6
      );
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_positions WHERE recruitment_period_id = v_period_id AND title = 'Staf Hubungan Eksternal & Kemitraan') THEN
      INSERT INTO public.recruitment_positions (recruitment_period_id, division_id, title, description, requirements, quota)
      VALUES (
        v_period_id, NULL,
        'Staf Hubungan Eksternal & Kemitraan',
        'Divisi: Kementerian Hubungan Luar. Menjalin relasi strategis dengan mitra korporasi, alumni, serta BEM universitas lain untuk kolaborasi program dan sponsorship. Komitmen waktu: 6 jam/minggu.',
        'Memiliki kemampuan negosiasi dan korespondensi formal (Bahasa Indonesia & Inggris); percaya diri dalam presentasi eksternal.',
        6
      );
    END IF;

    -- Requirements, Stages, Questions
    IF NOT EXISTS (SELECT 1 FROM public.recruitment_requirements WHERE recruitment_period_id = v_period_id) THEN
      INSERT INTO public.recruitment_requirements (recruitment_period_id, title, description, is_mandatory, sort_order) VALUES
      (v_period_id, 'Status Mahasiswa Aktif ITS', 'Terdaftar sebagai mahasiswa aktif program Sarjana atau Sarjana Terapan ITS.', TRUE, 1),
      (v_period_id, 'Berkas CV & Portofolio', 'Menyiapkan Curriculum Vitae terbaru dalam format PDF (maksimal 2 halaman).', TRUE, 2),
      (v_period_id, 'Komitmen Kepengurusan', 'Bersedia aktif mengikuti rapat koordinasi dan program kerja selama satu periode kabinet.', TRUE, 3);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_stages WHERE recruitment_period_id = v_period_id) THEN
      INSERT INTO public.recruitment_stages (recruitment_period_id, name, description, sequence_order, start_date, end_date) VALUES
      (v_period_id, 'Pendaftaran & Seleksi Berkas', 'Pengumpulan formulir, CV, dan jawaban esai motivasi.', 1, NOW() - INTERVAL '7 days', NOW() + INTERVAL '18 days'),
      (v_period_id, 'Focus Group Discussion (FGD)', 'Simulasi pemecahan masalah dan dinamika kelompok lintas kementerian.', 2, NOW() + INTERVAL '20 days', NOW() + INTERVAL '23 days'),
      (v_period_id, 'Wawancara Mendalam', 'Sesi wawancara bersama pimpinan kementerian terkait visi dan komitmen.', 3, NOW() + INTERVAL '25 days', NOW() + INTERVAL '28 days'),
      (v_period_id, 'Pengumuman Hasil Akhir', 'Publikasi kelulusan staf terpilih melalui dasbor pelamar.', 4, NOW() + INTERVAL '30 days', NOW() + INTERVAL '31 days');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_questions WHERE recruitment_period_id = v_period_id) THEN
      INSERT INTO public.recruitment_questions (recruitment_period_id, question_text, question_type, options, is_required, sort_order) VALUES
      (v_period_id, 'Tuliskan departemen dan angkatan Anda di ITS.', 'short_text', '[]'::jsonb, TRUE, 1),
      (v_period_id, 'Apa motivasi utama Anda bergabung dengan BEM ITS dan isu kampus apa yang ingin Anda kontribusikan?', 'long_text', '[]'::jsonb, TRUE, 2),
      (v_period_id, 'Ketersediaan waktu komitmen per minggu?', 'single_choice', '["4–6 jam/minggu","6–8 jam/minggu","> 8 jam/minggu"]'::jsonb, TRUE, 3);
    END IF;
  END IF;

  -- ============================================================================
  -- 2. OPEN: Open Recruitment ITS Robotics 2027 (pusat-robotika-its)
  -- ============================================================================
  SELECT id INTO v_org_id FROM public.organizations WHERE slug = 'pusat-robotika-its' LIMIT 1;
  IF v_org_id IS NOT NULL THEN
    v_period_id := '30000000-0000-4000-8000-000000000002';
    INSERT INTO public.recruitment_periods (
      id, organization_id, title, description, banner_url,
      selection_timeline, application_instructions, faqs, allow_multiple_positions,
      registration_open_at, registration_close_at, recruitment_status, published_at,
      is_demo, created_by
    ) VALUES (
      v_period_id, v_org_id,
      'Open Recruitment ITS Robotics 2027',
      'Simulasi rekrutmen anggota baru Tim Robotika ITS (Pusat Robotika ITS) untuk mempersiapkan tim riset dan kompetisi Kontes Robot Indonesia (KRI) serta kompetisi robotika internasional.' || E'\n\nManfaat bergabung: akses laboratorium robotika, bimbingan langsung dari senior dan dosen pembina, serta pengalaman riset terapan dan kompetisi nasional/internasional.',
      '/logos/pusat-robotika-its.jpg',
      'Pendaftaran -> Tes Dasar Teknis / Non-Teknis -> Workshop & Magang Singkat -> Wawancara -> Pengumuman',
      'Pilih posisi sesuai minat teknis atau manajerial Anda. Sertakan pengalaman proyek atau portofolio jika ada.',
      '[{"question":"Apakah mahasiswa non-teknik boleh mendaftar?","answer":"Tentu! Divisi Public Relations dan Manajemen Tim terbuka untuk seluruh jurusan di ITS termasuk Manajemen Bisnis."}]'::jsonb,
      FALSE,
      NOW() - INTERVAL '5 days', NOW() + INTERVAL '21 days', 'published', NOW() - INTERVAL '5 days',
      TRUE, v_seed_user_id
    ) ON CONFLICT (id) DO NOTHING;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_positions WHERE recruitment_period_id = v_period_id AND title = 'Mechanical Engineering') THEN
      INSERT INTO public.recruitment_positions (recruitment_period_id, title, description, requirements, quota) VALUES
      (v_period_id, 'Mechanical Engineering', 'Divisi: Mechanical & CAD. Merancang struktur rangka robot, mekanisme aktuator, simulasi kinematika 3D, serta fabrikasi komponen CNC/3D printing. Komitmen waktu: 10–14 jam/minggu.', 'Menguasai dasar CAD (SolidWorks/Inventor/Fusion 360); memahami mekanika dasar dan fabrikasi bengkel.', 6),
      (v_period_id, 'Electrical Engineering', 'Divisi: Electrical & Embedded. Mendesain skematik PCB, sistem distribusi daya baterai LiPo, integrasi sensor IMU/LiDAR, dan kontrol motor BLDC. Komitmen waktu: 10–14 jam/minggu.', 'Memahami dasar elektronika dan mikrokontroler (STM32/ESP32/Arduino); terbiasa membaca datasheet komponen dan menyolder.', 6),
      (v_period_id, 'Software Development', 'Divisi: Autonomous & AI Software. Mengembangkan algoritma computer vision, path planning, ROS2 middleware, serta sistem telemetri real-time. Komitmen waktu: 10–14 jam/minggu.', 'Menguasai C++ atau Python; familiar dengan Linux, Git, dan konsep dasar pemrograman berorientasi objek.', 7),
      (v_period_id, 'Research and Development', 'Divisi: Riset & Inovasi Robotika. Melakukan studi literatur sistem otonom terbaru, eksperimen sensor fusion, dan penyusunan dokumentasi teknis kompetisi. Komitmen waktu: 8–10 jam/minggu.', 'Minat kuat pada riset teknologi robotika; mampu membaca paper ilmiah berbahasa Inggris dan melakukan pengujian terstruktur.', 4),
      (v_period_id, 'Public Relations', 'Divisi: Non-Teknis & Branding. Mengelola komunikasi eksternal, proposal sponsorship tim, dokumentasi kompetisi, dan media sosial Pusat Robotika ITS. Komitmen waktu: 6–8 jam/minggu.', 'Kemampuan komunikasi verbal/tertulis yang baik; berpengalaman menyusun proposal kemitraan atau mengelola konten digital.', 4);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_requirements WHERE recruitment_period_id = v_period_id) THEN
      INSERT INTO public.recruitment_requirements (recruitment_period_id, title, description, is_mandatory, sort_order) VALUES
      (v_period_id, 'Mahasiswa Aktif ITS (Angkatan 2024–2026)', 'Diutamakan mahasiswa yang masih memiliki masa studi minimal 2 tahun ke depan.', TRUE, 1),
      (v_period_id, 'Bersedia Bekerja di Laboratorium', 'Siap mengikuti sesi pengembangan rutin di Pusat Robotika ITS Sukolilo.', TRUE, 2);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_stages WHERE recruitment_period_id = v_period_id) THEN
      INSERT INTO public.recruitment_stages (recruitment_period_id, name, description, sequence_order, start_date, end_date) VALUES
      (v_period_id, 'Seleksi Administrasi', 'Penilaian berkas dan ketertarikan divisi.', 1, NOW() - INTERVAL '5 days', NOW() + INTERVAL '21 days'),
      (v_period_id, 'Tes Kemampuan Dasar & Magang Lab', 'Pengenalan alat laboratorium dan pengerjaan mini-project sesuai divisi.', 2, NOW() + INTERVAL '23 days', NOW() + INTERVAL '30 days'),
      (v_period_id, 'Wawancara Tim Inti', 'Evaluasi komitmen, kerja sama tim, dan kesiapan menghadapi jadwal kompetisi.', 3, NOW() + INTERVAL '32 days', NOW() + INTERVAL '35 days');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_questions WHERE recruitment_period_id = v_period_id) THEN
      INSERT INTO public.recruitment_questions (recruitment_period_id, question_text, question_type, options, is_required, sort_order) VALUES
      (v_period_id, 'Sebutkan pengalaman proyek teknis atau organisasi yang pernah Anda kerjakan.', 'long_text', '[]'::jsonb, TRUE, 1),
      (v_period_id, 'Tautan GitHub / Portofolio / LinkedIn (opsional)', 'short_text', '[]'::jsonb, FALSE, 2);
    END IF;
  END IF;

  -- ============================================================================
  -- 3. OPEN: Anargya ITS EV Team Recruitment (anargya-its-ev-team)
  -- ============================================================================
  SELECT id INTO v_org_id FROM public.organizations WHERE slug = 'anargya-its-ev-team' LIMIT 1;
  IF v_org_id IS NOT NULL THEN
    v_period_id := '30000000-0000-4000-8000-000000000003';
    INSERT INTO public.recruitment_periods (
      id, organization_id, title, description, banner_url,
      selection_timeline, application_instructions, faqs, allow_multiple_positions,
      registration_open_at, registration_close_at, recruitment_status, published_at,
      is_demo, created_by
    ) VALUES (
      v_period_id, v_org_id,
      'Anargya Engineering & Business Team Recruitment',
      'Simulasi rekrutmen anggota baru Anargya ITS EV Team untuk pengembangan mobil balap listrik Formula Student menuju ajang Formula SAE Australasia dan kompetisi kendaraan listrik internasional.' || E'\n\nManfaat bergabung: pengalaman riset kendaraan listrik berstandar internasional, kolaborasi lintas disiplin teknik dan bisnis, serta networking industri otomotif.',
      '/logos/anargya-its-ev-team.png',
      'Registrasi -> Seleksi Berkas -> Technical/Business Case Test -> Wawancara -> Onboarding',
      'Lengkapi seluruh pertanyaan pendaftaran. Untuk posisi Non-Technical (Business Plan & Sponsorship), disarankan memiliki minat pada strategi bisnis dan manajemen anggaran.',
      '[{"question":"Apakah mahasiswa Manajemen Bisnis bisa mendaftar?","answer":"Sangat bisa! Anargya memiliki sub-tim Business Plan Presentation dan Cost & Manufacturing yang krusial dalam kompetisi Formula Student."}]'::jsonb,
      FALSE,
      NOW() - INTERVAL '10 days', NOW() + INTERVAL '14 days', 'published', NOW() - INTERVAL '10 days',
      TRUE, v_seed_user_id
    ) ON CONFLICT (id) DO NOTHING;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_positions WHERE recruitment_period_id = v_period_id AND title = 'Powertrain & Battery System') THEN
      INSERT INTO public.recruitment_positions (recruitment_period_id, title, description, requirements, quota) VALUES
      (v_period_id, 'Powertrain & Battery System', 'Divisi: Electrical & Powertrain. Merancang Battery Management System (BMS), integrasi inverter, dan manajemen termal baterai tegangan tinggi. Komitmen waktu: 10–12 jam/minggu.', 'Memahami rangkaian listrik dan sistem baterai; mengutamakan standar keselamatan kerja tegangan tinggi.', 5),
      (v_period_id, 'Chassis & Aerodynamics', 'Divisi: Mechanical. Melakukan analisis struktural rangka spaceframe (FEA) serta simulasi CFD aerodinamika bodi mobil balap. Komitmen waktu: 10–12 jam/minggu.', 'Menguasai dasar SolidWorks dan tertarik pada simulasi ANSYS Fluent / Structural.', 5),
      (v_period_id, 'Business Plan & Cost Analysis', 'Divisi: Non-Technical (Business). Menyusun model bisnis komersialisasi prototipe EV, analisis struktur biaya manufaktur (Cost Report), dan presentasi investor di kompetisi Formula SAE. Komitmen waktu: 7–9 jam/minggu.', 'Memiliki kemampuan analisis keuangan, penyusunan business plan, dan presentasi berbahasa Inggris yang baik.', 4),
      (v_period_id, 'Sponsorship & Media Relation', 'Divisi: Non-Technical (External). Mengelola hubungan dengan sponsor industri, penyusunan deck kemitraan, dan publikasi progres riset tim. Komitmen waktu: 6–8 jam/minggu.', 'Komunikatif, rapi dalam korespondensi korporat, dan mampu mengelola linimasa kemitraan.', 4);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_stages WHERE recruitment_period_id = v_period_id) THEN
      INSERT INTO public.recruitment_stages (recruitment_period_id, name, description, sequence_order, start_date, end_date) VALUES
      (v_period_id, 'Seleksi Administrasi', 'Evaluasi profil dan motivasi bergabung dengan tim Formula EV.', 1, NOW() - INTERVAL '10 days', NOW() + INTERVAL '14 days'),
      (v_period_id, 'Technical / Business Case Challenge', 'Penyelesaian studi kasus singkat sesuai divisi pilihan.', 2, NOW() + INTERVAL '16 days', NOW() + INTERVAL '20 days'),
      (v_period_id, 'Panel Interview', 'Wawancara bersama Team Leader dan Kepala Divisi.', 3, NOW() + INTERVAL '22 days', NOW() + INTERVAL '25 days');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_questions WHERE recruitment_period_id = v_period_id) THEN
      INSERT INTO public.recruitment_questions (recruitment_period_id, question_text, question_type, options, is_required, sort_order) VALUES
      (v_period_id, 'Mengapa Anda tertarik berkontribusi pada pengembangan mobil balap listrik Formula Student?', 'long_text', '[]'::jsonb, TRUE, 1),
      (v_period_id, 'Tingkat kemahiran Bahasa Inggris (lisan & tulisan)?', 'single_choice', '["Dasar","Menengah","Mahir / Lancar"]'::jsonb, TRUE, 2);
    END IF;
  END IF;

  -- ============================================================================
  -- 4. OPEN: Mahagana Volunteer Recruitment (mahagana-its)
  -- ============================================================================
  SELECT id INTO v_org_id FROM public.organizations WHERE slug = 'mahagana-its' LIMIT 1;
  IF v_org_id IS NOT NULL THEN
    v_period_id := '30000000-0000-4000-8000-000000000004';
    INSERT INTO public.recruitment_periods (
      id, organization_id, title, description, banner_url,
      selection_timeline, application_instructions, faqs, allow_multiple_positions,
      registration_open_at, registration_close_at, recruitment_status, published_at,
      is_demo, created_by
    ) VALUES (
      v_period_id, v_org_id,
      'Mahagana ITS Volunteer Recruitment 2027',
      'Simulasi rekrutmen relawan Mahasiswa Penanggulangan Bencana (Mahagana) ITS untuk edukasi mitigasi bencana, pelatihan pertolongan pertama, serta kesiapsiagaan tanggap darurat kampus dan masyarakat.' || E'\n\nManfaat bergabung: sertifikasi pelatihan dasar pertolongan pertama & SAR dasar, pengalaman pengabdian masyarakat, dan solidaritas relawan lintas jurusan.',
      NULL,
      'Pendaftaran -> Pemeriksaan Kesehatan & Komitmen -> Wawancara -> Diklat Dasar Relawan',
      'Pastikan kondisi fisik sehat dan siap mengikuti sesi pelatihan lapangan dasar.',
      '[{"question":"Apakah harus memiliki pengalaman SAR sebelumnya?","answer":"Tidak wajib. Seluruh relawan terpilih akan mendapatkan pelatihan dasar kebencanaan dan pertolongan pertama."}]'::jsonb,
      TRUE,
      NOW() - INTERVAL '3 days', NOW() + INTERVAL '25 days', 'published', NOW() - INTERVAL '3 days',
      TRUE, v_seed_user_id
    ) ON CONFLICT (id) DO NOTHING;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_positions WHERE recruitment_period_id = v_period_id AND title = 'Relawan Tanggap Darurat & Evakuasi') THEN
      INSERT INTO public.recruitment_positions (recruitment_period_id, title, description, requirements, quota) VALUES
      (v_period_id, 'Relawan Tanggap Darurat & Evakuasi', 'Divisi: Operasi Lapangan. Terlibat dalam simulasi evakuasi bencana kampus, pendirian posko darurat, dan respons cepat kebencanaan. Komitmen waktu: 5–8 jam/minggu.', 'Kondisi fisik prima; tenang dalam situasi darurat; bersedia mengikuti latihan fisik dan simulasi lapangan.', 12),
      (v_period_id, 'Tim Medis & Pertolongan Pertama (P3K)', 'Divisi: Kesehatan & Medis. Memberikan edukasi P3K dasar, mengelola logistik obat-obatan kegiatan, dan mendukung tim medis saat aksi kemanusiaan. Komitmen waktu: 4–6 jam/minggu.', 'Memiliki ketertarikan pada bidang kesehatan/P3K; teliti dalam pencatatan logistik medis.', 8),
      (v_period_id, 'Edukator Mitigasi & Kampanye Publik', 'Divisi: Edukasi & Informasi. Menyusun materi sosialisasi kesiapsiagaan bencana untuk sekolah dan komunitas sekitar Surabaya. Komitmen waktu: 4–6 jam/minggu.', 'Komunikatif, senang mengajar/sosialisasi publik, dan mampu membuat materi presentasi edukatif.', 8);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_stages WHERE recruitment_period_id = v_period_id) THEN
      INSERT INTO public.recruitment_stages (recruitment_period_id, name, description, sequence_order, start_date, end_date) VALUES
      (v_period_id, 'Pendaftaran Relawan', 'Pengisian data diri dan riwayat kesehatan dasar.', 1, NOW() - INTERVAL '3 days', NOW() + INTERVAL '25 days'),
      (v_period_id, 'Wawancara & Kesiapan Fisik', 'Diskusi motivasi kerelawanan dan kesiapan mengikuti diklat.', 2, NOW() + INTERVAL '27 days', NOW() + INTERVAL '30 days'),
      (v_period_id, 'Diklat Dasar Kebencanaan', 'Pelatihan lapangan terpadu bagi calon relawan Mahagana.', 3, NOW() + INTERVAL '33 days', NOW() + INTERVAL '35 days');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_questions WHERE recruitment_period_id = v_period_id) THEN
      INSERT INTO public.recruitment_questions (recruitment_period_id, question_text, question_type, options, is_required, sort_order) VALUES
      (v_period_id, 'Apakah Anda memiliki riwayat kondisi kesehatan khusus yang perlu diperhatikan saat aktivitas lapangan?', 'short_text', '[]'::jsonb, TRUE, 1),
      (v_period_id, 'Ceritakan pengalaman Anda dalam kegiatan sosial atau kerelawanan sebelumnya.', 'long_text', '[]'::jsonb, FALSE, 2);
    END IF;
  END IF;

  -- ============================================================================
  -- 5. OPEN: BMSA ITS Open Recruitment Staff Muda (bmsa-its)
  -- ============================================================================
  SELECT id INTO v_org_id FROM public.organizations WHERE slug = 'bmsa-its' LIMIT 1;
  IF v_org_id IS NOT NULL THEN
    v_period_id := '30000000-0000-4000-8000-000000000005';
    INSERT INTO public.recruitment_periods (
      id, organization_id, title, description, banner_url,
      selection_timeline, application_instructions, faqs, allow_multiple_positions,
      registration_open_at, registration_close_at, recruitment_status, published_at,
      is_demo, created_by
    ) VALUES (
      v_period_id, v_org_id,
      'Open Recruitment Staff Muda BMSA ITS',
      'Simulasi rekrutmen staf muda Business Management Student Association (BMSA) Departemen Manajemen Bisnis ITS untuk menggerakkan program kewirausahaan, MANIFEST, inkubator bisnis Improve, dan pengembangan karier mahasiswa MB.' || E'\n\nManfaat bergabung: praktik langsung manajemen acara bisnis, mentorship dari senior & alumni Manajemen Bisnis ITS, dan akses jejaring korporat.',
      '/logos/its-official.png',
      'Pendaftaran -> Seleksi Berkas -> Case Study & Wawancara -> Pengumuman',
      'Khusus untuk mahasiswa aktif Departemen Manajemen Bisnis ITS. Pilih departemen internal BMSA sesuai minat pengembangan diri Anda.',
      '[{"question":"Apakah boleh memilih lebih dari satu departemen di BMSA?","answer":"Ya, Anda dapat memilih hingga 2 posisi prioritas saat mendaftar."}]'::jsonb,
      TRUE,
      NOW() - INTERVAL '4 days', NOW() + INTERVAL '16 days', 'published', NOW() - INTERVAL '4 days',
      TRUE, v_seed_user_id
    ) ON CONFLICT (id) DO NOTHING;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_positions WHERE recruitment_period_id = v_period_id AND title = 'Staff Entrepreneurship & Business Incubator') THEN
      INSERT INTO public.recruitment_positions (recruitment_period_id, title, description, requirements, quota) VALUES
      (v_period_id, 'Staff Entrepreneurship & Business Incubator', 'Divisi: Departemen Kewirausahaan. Mengelola program inkubasi bisnis mahasiswa (Improve), business matching, dan pelatihan validasi ide bisnis. Komitmen waktu: 6–8 jam/minggu.', 'Mahasiswa Manajemen Bisnis ITS; memiliki ketertarikan tinggi pada ekosistem startup dan UMKM.', 6),
      (v_period_id, 'Staff External Affairs & Corporate Relation', 'Divisi: Departemen Hubungan Eksternal. Menyelenggarakan Company Visit, Career Class, serta menjalin kerja sama dengan mitra industri. Komitmen waktu: 6 jam/minggu.', 'Komunikatif, memiliki kemampuan public speaking dan penulisan email profesional.', 5),
      (v_period_id, 'Staff Student Welfare & Academic Advocacy', 'Divisi: Departemen Advokasi & Kesejahteraan Mahasiswa. Menghimpun aspirasi akademik mahasiswa MB, mengelola bank materi belajar, dan beasiswa. Komitmen waktu: 5 jam/minggu.', 'Peka terhadap kebutuhan mahasiswa, teliti dalam pengumpulan data survei, dan responsif.', 5),
      (v_period_id, 'Staff Creative Media & Digital Marketing', 'Divisi: Biro Media Kreatif. Merancang kampanye konten Instagram/LinkedIn BMSA, copywriting, dan dokumentasi acara MANIFEST. Komitmen waktu: 5–7 jam/minggu.', 'Terbiasa menggunakan Canva/Figma/CapCut; memahami tren konten digital dan copywriting.', 5);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_stages WHERE recruitment_period_id = v_period_id) THEN
      INSERT INTO public.recruitment_stages (recruitment_period_id, name, description, sequence_order, start_date, end_date) VALUES
      (v_period_id, 'Pendaftaran & Screening CV', 'Pengumpulan formulir dan motivasi bergabung BMSA.', 1, NOW() - INTERVAL '4 days', NOW() + INTERVAL '16 days'),
      (v_period_id, 'Wawancara & Mini Business Case', 'Diskusi studi kasus singkat seputar program kerja departemen.', 2, NOW() + INTERVAL '18 days', NOW() + INTERVAL '22 days'),
      (v_period_id, 'Pengumuman Staf Muda', 'Rilis hasil seleksi dan welcoming party.', 3, NOW() + INTERVAL '24 days', NOW() + INTERVAL '25 days');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_questions WHERE recruitment_period_id = v_period_id) THEN
      INSERT INTO public.recruitment_questions (recruitment_period_id, question_text, question_type, options, is_required, sort_order) VALUES
      (v_period_id, 'Program kerja BMSA apa yang paling ingin Anda kembangkan dan mengapa?', 'long_text', '[]'::jsonb, TRUE, 1),
      (v_period_id, 'Apakah Anda sedang aktif di kepanitiaan/organisasi lain semester ini?', 'single_choice', '["Tidak ada","1 organisasi/kepanitiaan","Lebih dari 1 organisasi"]'::jsonb, TRUE, 2);
    END IF;
  END IF;

  -- ============================================================================
  -- 6. UPCOMING: Antasena Research Team Recruitment (antasena-its-team)
  -- ============================================================================
  SELECT id INTO v_org_id FROM public.organizations WHERE slug = 'antasena-its-team' LIMIT 1;
  IF v_org_id IS NOT NULL THEN
    v_period_id := '30000000-0000-4000-8000-000000000006';
    INSERT INTO public.recruitment_periods (
      id, organization_id, title, description, banner_url,
      selection_timeline, application_instructions, faqs, allow_multiple_positions,
      registration_open_at, registration_close_at, recruitment_status, published_at,
      is_demo, created_by
    ) VALUES (
      v_period_id, v_org_id,
      'Antasena Hydrogen Car Research Team Recruitment',
      'Simulasi rekrutmen anggota baru Tim Antasena ITS — tim riset mobil hemat energi berbahan bakar hidrogen pertama di Indonesia yang berlaga di Shell Eco-marathon Asia.' || E'\n\nManfaat bergabung: pengalaman riset teknologi energi bersih hidrogen, akses bengkel riset energi terbarukan, dan peluang mewakili Indonesia di kancah internasional.',
      '/logos/antasena-its-team.png',
      'Pembukaan Pendaftaran -> Seleksi Administrasi -> Tes Teknis/Non-Teknis -> Wawancara -> Pengumuman',
      'Pendaftaran akan dibuka segera. Siapkan CV dan portofolio proyek Anda sejak dini.',
      '[{"question":"Kapan pendaftaran dibuka?","answer":"Pendaftaran akan dibuka sesuai jadwal yang tertera pada halaman ini."}]'::jsonb,
      FALSE,
      NOW() + INTERVAL '10 days', NOW() + INTERVAL '35 days', 'published', NOW() - INTERVAL '1 day',
      TRUE, v_seed_user_id
    ) ON CONFLICT (id) DO NOTHING;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_positions WHERE recruitment_period_id = v_period_id AND title = 'Hydrogen Fuel Cell Engineer') THEN
      INSERT INTO public.recruitment_positions (recruitment_period_id, title, description, requirements, quota) VALUES
      (v_period_id, 'Hydrogen Fuel Cell Engineer', 'Divisi: Energy & Propulsion. Melakukan optimasi sistem fuel cell hidrogen, manajemen suplai gas, dan pengujian efisiensi bahan bakar. Komitmen waktu: 10–12 jam/minggu.', 'Memahami termodinamika dasar atau teknik kimia/mesin; teliti terhadap prosedur keselamatan laboratorium.', 4),
      (v_period_id, 'Composite & Body Manufacturing', 'Divisi: Mechanical Body. Merancang dan memfabrikasi bodi kendaraan ringan berbahan serat karbon (carbon fiber) untuk efisiensi aerodinamika maksimal. Komitmen waktu: 10–12 jam/minggu.', 'Tertarik pada material komposit dan manufaktur bodi kendaraan; mampu bekerja teliti di bengkel.', 5),
      (v_period_id, 'Telemetry & IoT Developer', 'Divisi: Electrical & Telemetry. Mengembangkan dashboard pemantauan konsumsi energi real-time dan sistem sensor kendaraan. Komitmen waktu: 8–10 jam/minggu.', 'Memahami pemrograman mikrokontroler dan komunikasi nirkabel (LoRa/MQTT).', 4),
      (v_period_id, 'Non-Technical & Sponsorship Officer', 'Divisi: Managerial & Partnership. Mengelola komunikasi dengan mitra energi, pelaporan anggaran, serta publikasi riset tim. Komitmen waktu: 6–8 jam/minggu.', 'Mampu menyusun proposal kemitraan strategis dan memiliki kemampuan komunikasi profesional.', 4);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_stages WHERE recruitment_period_id = v_period_id) THEN
      INSERT INTO public.recruitment_stages (recruitment_period_id, name, description, sequence_order, start_date, end_date) VALUES
      (v_period_id, 'Registrasi Online', 'Pengisian formulir dan unggah CV.', 1, NOW() + INTERVAL '10 days', NOW() + INTERVAL '35 days'),
      (v_period_id, 'Technical & Case Assessment', 'Uji kompetensi dasar sesuai divisi pilihan.', 2, NOW() + INTERVAL '37 days', NOW() + INTERVAL '41 days'),
      (v_period_id, 'Wawancara Akhir', 'Penilaian komitmen jangka panjang oleh manajer tim.', 3, NOW() + INTERVAL '43 days', NOW() + INTERVAL '46 days');
    END IF;
  END IF;

  -- ============================================================================
  -- 7. UPCOMING: Maritime Challenge New Member Recruitment (maritime-challenge-its)
  -- ============================================================================
  SELECT id INTO v_org_id FROM public.organizations WHERE slug = 'maritime-challenge-its' LIMIT 1;
  IF v_org_id IS NOT NULL THEN
    v_period_id := '30000000-0000-4000-8000-000000000007';
    INSERT INTO public.recruitment_periods (
      id, organization_id, title, description, banner_url,
      selection_timeline, application_instructions, faqs, allow_multiple_positions,
      registration_open_at, registration_close_at, recruitment_status, published_at,
      is_demo, created_by
    ) VALUES (
      v_period_id, v_org_id,
      'Maritime Challenge ITS New Member Recruitment',
      'Simulasi rekrutmen kru baru UKM Maritime Challenge ITS untuk pengembangan keterampilan bahari, navigasi laut, dayung tradisional, serta partisipasi dalam kompetisi maritim internasional Atlantic Challenge.' || E'\n\nManfaat bergabung: pelatihan navigasi & keselamatan laut, kerja sama tim kru kapal layar/dayung, dan kesempatan berkompetisi di ajang maritim dunia.',
      '/logos/maritime-challenge-its.png',
      'Pembukaan Pendaftaran -> Tes Fisik & Renang Dasar -> Wawancara -> Pelatihan Kru Baru',
      'Rekrutmen segera dibuka. Calon pelamar diharapkan siap mengikuti latihan fisik dan perairan.',
      '[{"question":"Apakah harus bisa berenang?","answer":"Kemampuan dasar renang atau kesiapan mengikuti kelas adaptasi air sangat disarankan demi keselamatan latihan."}]'::jsonb,
      FALSE,
      NOW() + INTERVAL '14 days', NOW() + INTERVAL '40 days', 'published', NOW() - INTERVAL '1 day',
      TRUE, v_seed_user_id
    ) ON CONFLICT (id) DO NOTHING;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_positions WHERE recruitment_period_id = v_period_id AND title = 'Crew Dayung & Layar (Seamanship)') THEN
      INSERT INTO public.recruitment_positions (recruitment_period_id, title, description, requirements, quota) VALUES
      (v_period_id, 'Crew Dayung & Layar (Seamanship)', 'Divisi: Seamanship & Pelayaran. Mengoperasikan kapal Bantry Bay Gig, teknik mendayung sinkron, serta manuver layar laut. Komitmen waktu: 6–8 jam/minggu (termasuk latihan akhir pekan).', 'Stamina fisik baik; disiplin tinggi terhadap komando tim; bersedia berlatih di perairan terbuka.', 10),
      (v_period_id, 'Navigasi & Keselamatan Maritim', 'Divisi: Navigasi & Logistik Laut. Mengelola pembacaan peta laut, kompas, simpul tali-temali kapal, serta prosedur keselamatan pelayaran. Komitmen waktu: 5–7 jam/minggu.', 'Teliti, memiliki minat pada ilmu navigasi laut dan manajemen perlengkapan kapal.', 6),
      (v_period_id, 'Manajemen Kontingen & Media Bahari', 'Divisi: Administrasi & Media. Mengatur persiapan logistik kontingen kompetisi internasional, dokumentasi pelayaran, dan publikasi kegiatan UKM. Komitmen waktu: 5 jam/minggu.', 'Terorganisir dalam administrasi acara dan mampu memproduksi konten dokumentasi lapangan.', 4);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_stages WHERE recruitment_period_id = v_period_id) THEN
      INSERT INTO public.recruitment_stages (recruitment_period_id, name, description, sequence_order, start_date, end_date) VALUES
      (v_period_id, 'Pendaftaran Online', 'Pengumpulan formulir pendaftaran calon kru.', 1, NOW() + INTERVAL '14 days', NOW() + INTERVAL '40 days'),
      (v_period_id, 'Seleksi Fisik & Adaptasi Perairan', 'Tes kebugaran dasar di kolam renang dan lapangan ITS.', 2, NOW() + INTERVAL '42 days', NOW() + INTERVAL '45 days'),
      (v_period_id, 'Wawancara & Pengukuhan Kru', 'Penilaian komitmen tim dan pengenalan budaya bahari.', 3, NOW() + INTERVAL '47 days', NOW() + INTERVAL '49 days');
    END IF;
  END IF;

  -- ============================================================================
  -- 8. UPCOMING: KPPL New Member Recruitment (kppl-its)
  -- ============================================================================
  SELECT id INTO v_org_id FROM public.organizations WHERE slug = 'kppl-its' LIMIT 1;
  IF v_org_id IS NOT NULL THEN
    v_period_id := '30000000-0000-4000-8000-000000000008';
    INSERT INTO public.recruitment_periods (
      id, organization_id, title, description, banner_url,
      selection_timeline, application_instructions, faqs, allow_multiple_positions,
      registration_open_at, registration_close_at, recruitment_status, published_at,
      is_demo, created_by
    ) VALUES (
      v_period_id, v_org_id,
      'KPPL ITS New Member Recruitment 2027',
      'Simulasi rekrutmen anggota baru Kelompok Pecinta dan Pemerhati Lingkungan (KPPL) ITS untuk riset keanekaragaman hayati kampus, konservasi mangrove pesisir Surabaya, dan kampanye keberlanjutan.' || E'\n\nManfaat bergabung: pengalaman riset ekologi lapangan, keterlibatan langsung pada program ITS Eco-Campus, dan jejaring komunitas lingkungan.',
      '/logos/kppl-its.png',
      'Pendaftaran -> Seleksi Esai Lingkungan -> Wawancara -> Pengabdian Lapangan Awal',
      'Pendaftaran akan segera dibuka. Siapkan esai singkat mengenai isu lingkungan di sekitar kampus atau Surabaya.',
      '[{"question":"Apakah terbuka untuk mahasiswa di luar Teknik Lingkungan?","answer":"Ya! KPPL ITS terbuka untuk seluruh mahasiswa ITS yang peduli terhadap isu lingkungan dan keberlanjutan."}]'::jsonb,
      TRUE,
      NOW() + INTERVAL '7 days', NOW() + INTERVAL '30 days', 'published', NOW() - INTERVAL '1 day',
      TRUE, v_seed_user_id
    ) ON CONFLICT (id) DO NOTHING;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_positions WHERE recruitment_period_id = v_period_id AND title = 'Peneliti Ekologi & Konservasi') THEN
      INSERT INTO public.recruitment_positions (recruitment_period_id, title, description, requirements, quota) VALUES
      (v_period_id, 'Peneliti Ekologi & Konservasi', 'Divisi: Riset & Konservasi. Melakukan pendataan flora/fauna kampus, monitoring ekosistem mangrove, serta penyusunan laporan ilmiah konservasi. Komitmen waktu: 5–7 jam/minggu.', 'Memiliki minat pada studi ekologi dan observasi lapangan; teliti dalam pencatatan data.', 8),
      (v_period_id, 'Penggerak Eco-Campus & Bank Sampah', 'Divisi: Pengelolaan Lingkungan. Menginisiasi program pemilahan sampah, pengomposan kampus, dan audit lingkungan kegiatan kemahasiswaan. Komitmen waktu: 4–6 jam/minggu.', 'Proaktif, mampu menggerakkan komunitas, dan tertarik pada ekonomi sirkular.', 7),
      (v_period_id, 'Kampanye Kreatif & Edukasi Publik', 'Divisi: Media & Edukasi. Merancang konten kampanye lingkungan digital serta modul edukasi perubahan iklim untuk masyarakat. Komitmen waktu: 4–6 jam/minggu.', 'Kreatif dalam penyusunan materi visual/tulisan dan komunikatif dalam sosialisasi.', 5);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_stages WHERE recruitment_period_id = v_period_id) THEN
      INSERT INTO public.recruitment_stages (recruitment_period_id, name, description, sequence_order, start_date, end_date) VALUES
      (v_period_id, 'Pendaftaran & Esai Singkat', 'Pengisian formulir dan gagasan aksi lingkungan.', 1, NOW() + INTERVAL '7 days', NOW() + INTERVAL '30 days'),
      (v_period_id, 'Wawancara Komunitas', 'Sesi diskusi santai seputar minat konservasi dan kesediaan waktu.', 2, NOW() + INTERVAL '32 days', NOW() + INTERVAL '36 days');
    END IF;
  END IF;

  -- ============================================================================
  -- 9. IN PROGRESS: Recruitment Staff Ahli DPM ITS (dpm-its)
  -- ============================================================================
  SELECT id INTO v_org_id FROM public.organizations WHERE slug = 'dpm-its' LIMIT 1;
  IF v_org_id IS NOT NULL THEN
    v_period_id := '30000000-0000-4000-8000-000000000009';
    INSERT INTO public.recruitment_periods (
      id, organization_id, title, description, banner_url,
      selection_timeline, application_instructions, faqs, allow_multiple_positions,
      registration_open_at, registration_close_at, recruitment_status, published_at, results_published_at,
      is_demo, created_by
    ) VALUES (
      v_period_id, v_org_id,
      'Recruitment Staff Ahli DPM ITS',
      'Simulasi rekrutmen Staf Ahli Dewan Perwakilan Mahasiswa (DPM) ITS dalam mendukung fungsi legislasi, pengawasan kinerja eksekutif KM ITS, serta pengelolaan aspirasi mahasiswa.' || E'\n\nStatus saat ini: Pendaftaran telah ditutup dan tahap seleksi wawancara/FGD sedang berlangsung.',
      '/logos/its-official.png',
      'Pendaftaran (Selesai) -> Seleksi Administrasi (Selesai) -> Wawancara Komisi (Sedang Berlangsung) -> Pengumuman',
      'Pendaftaran telah berakhir. Pelamar yang telah mendaftar dapat memantau jadwal wawancara melalui menu Lamaran Saya.',
      '[{"question":"Kapan hasil wawancara diumumkan?","answer":"Hasil akhir seleksi dijadwalkan diumumkan dalam 7 hari kerja setelah sesi wawancara selesai."}]'::jsonb,
      FALSE,
      NOW() - INTERVAL '30 days', NOW() - INTERVAL '5 days', 'published', NOW() - INTERVAL '30 days', NULL,
      TRUE, v_seed_user_id
    ) ON CONFLICT (id) DO NOTHING;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_positions WHERE recruitment_period_id = v_period_id AND title = 'Staf Ahli Komisi Legislasi') THEN
      INSERT INTO public.recruitment_positions (recruitment_period_id, title, description, requirements, quota) VALUES
      (v_period_id, 'Staf Ahli Komisi Legislasi', 'Divisi: Komisi Legislasi. Membantu penyusunan draf peraturan KM ITS, riset konstitusi kemahasiswaan, dan harmonisasi produk hukum. Komitmen waktu: 6–8 jam/minggu.', 'Teliti dalam penyusunan naskah hukum/tata tertib; memahami dasar Konstitusi KM ITS.', 6),
      (v_period_id, 'Staf Ahli Komisi Pengawasan', 'Divisi: Komisi Pengawasan. Melakukan evaluasi berkala atas realisasi program kerja dan transparansi anggaran BEM ITS. Komitmen waktu: 6–8 jam/minggu.', 'Objektif, mampu membaca laporan pertanggungjawaban keuangan/kegiatan secara kritis.', 6),
      (v_period_id, 'Staf Ahli Komisi Aspirasi & Publikasi', 'Divisi: Komisi Aspirasi. Mengelola kanal pengaduan mahasiswa, survei kepuasan layanan kampus, serta publikasi sidang parlemen. Komitmen waktu: 5–7 jam/minggu.', 'Terampil mengolah data survei dan merangkum notulensi forum menjadi ringkasan publik.', 5);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_stages WHERE recruitment_period_id = v_period_id) THEN
      INSERT INTO public.recruitment_stages (recruitment_period_id, name, description, sequence_order, start_date, end_date, applicant_visible_status) VALUES
      (v_period_id, 'Seleksi Administrasi', 'Verifikasi berkas dan esai legislatif.', 1, NOW() - INTERVAL '30 days', NOW() - INTERVAL '5 days', 'Selesai'),
      (v_period_id, 'Wawancara Komisi', 'Sesi wawancara mendalam bersama anggota dewan komisi terkait.', 2, NOW() - INTERVAL '4 days', NOW() + INTERVAL '4 days', 'Sedang Berlangsung'),
      (v_period_id, 'Sidang Pleno Penetapan', 'Pengesahan staf ahli terpilih dan pengumuman hasil.', 3, NOW() + INTERVAL '6 days', NOW() + INTERVAL '8 days', 'Terjadwal');
    END IF;
  END IF;

  -- ============================================================================
  -- 10. IN PROGRESS: SRE ITS Student Chapter Recruitment (sre-its)
  -- ============================================================================
  SELECT id INTO v_org_id FROM public.organizations WHERE slug = 'sre-its' LIMIT 1;
  IF v_org_id IS NOT NULL THEN
    v_period_id := '30000000-0000-4000-8000-000000000010';
    INSERT INTO public.recruitment_periods (
      id, organization_id, title, description, banner_url,
      selection_timeline, application_instructions, faqs, allow_multiple_positions,
      registration_open_at, registration_close_at, recruitment_status, published_at, results_published_at,
      is_demo, created_by
    ) VALUES (
      v_period_id, v_org_id,
      'SRE ITS Student Chapter Recruitment',
      'Simulasi rekrutmen pengurus Society of Renewable Energy (SRE) ITS Student Chapter untuk mendorong riset, edukasi, dan kolaborasi transisi energi terbarukan di kalangan mahasiswa.' || E'\n\nStatus saat ini: Tahap penilaian studi kasus dan wawancara sedang berlangsung.',
      '/logos/sre-its.jpeg',
      'Pendaftaran (Selesai) -> Penilaian Studi Kasus (Berlangsung) -> Wawancara -> Pengumuman',
      'Pendaftaran telah ditutup. Kandidat terpilih akan menerima pembaruan jadwal seleksi melalui dasbor aplikasi.',
      '[]'::jsonb,
      TRUE,
      NOW() - INTERVAL '25 days', NOW() - INTERVAL '3 days', 'published', NOW() - INTERVAL '25 days', NULL,
      TRUE, v_seed_user_id
    ) ON CONFLICT (id) DO NOTHING;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_positions WHERE recruitment_period_id = v_period_id AND title = 'Renewable Energy Research Analyst') THEN
      INSERT INTO public.recruitment_positions (recruitment_period_id, title, description, requirements, quota) VALUES
      (v_period_id, 'Renewable Energy Research Analyst', 'Divisi: Research & Development. Menyusun artikel kajian energi surya, angin, dan transisi energi bersih di Indonesia. Komitmen waktu: 5–7 jam/minggu.', 'Memiliki minat pada isu energi baru terbarukan dan mampu menulis kajian berbasis data.', 6),
      (v_period_id, 'Project & Event Officer', 'Divisi: Project Management. Mengelola seminar energi nasional, kompetisi energi terbarukan, dan kunjungan industri pembangkit listrik. Komitmen waktu: 6–8 jam/minggu.', 'Berpengalaman mengelola kepanitiaan acara serta terbiasa menyusun timeline dan RAB.', 6),
      (v_period_id, 'Partnership & Corporate Relations', 'Divisi: External Relations. Membangun kemitraan dengan perusahaan energi, lembaga riset, dan SRE chapter universitas lain. Komitmen waktu: 5–7 jam/minggu.', 'Mampu berkomunikasi profesional dalam Bahasa Indonesia dan Inggris; memiliki jiwa kolaboratif.', 5);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_stages WHERE recruitment_period_id = v_period_id) THEN
      INSERT INTO public.recruitment_stages (recruitment_period_id, name, description, sequence_order, start_date, end_date, applicant_visible_status) VALUES
      (v_period_id, 'Seleksi Berkas & Esai', 'Penilaian latar belakang dan ketertarikan di bidang energi terbarukan.', 1, NOW() - INTERVAL '25 days', NOW() - INTERVAL '3 days', 'Selesai'),
      (v_period_id, 'Focus Group & Wawancara', 'Diskusi studi kasus transisi energi dan wawancara panel.', 2, NOW() - INTERVAL '2 days', NOW() + INTERVAL '5 days', 'Sedang Berlangsung'),
      (v_period_id, 'Pengumuman Pengurus Terpilih', 'Rilis hasil seleksi akhir melalui platform.', 3, NOW() + INTERVAL '7 days', NOW() + INTERVAL '8 days', 'Terjadwal');
    END IF;
  END IF;

  -- ============================================================================
  -- 11. IN PROGRESS: ITS Team Sapuangin Recruitment (its-team-sapuangin)
  -- ============================================================================
  SELECT id INTO v_org_id FROM public.organizations WHERE slug = 'its-team-sapuangin' LIMIT 1;
  IF v_org_id IS NOT NULL THEN
    v_period_id := '30000000-0000-4000-8000-000000000011';
    INSERT INTO public.recruitment_periods (
      id, organization_id, title, description, banner_url,
      selection_timeline, application_instructions, faqs, allow_multiple_positions,
      registration_open_at, registration_close_at, recruitment_status, published_at, results_published_at,
      is_demo, created_by
    ) VALUES (
      v_period_id, v_org_id,
      'ITS Team Sapuangin New Member Recruitment',
      'Simulasi rekrutmen anggota baru ITS Team Sapuangin — tim riset kendaraan hemat energi juara dunia Shell Eco-marathon untuk divisi teknis dan manajerial.' || E'\n\nStatus saat ini: Pendaftaran telah ditutup, kandidat sedang menjalani tahap wawancara dan uji bengkel.',
      '/logos/its-team-sapuangin.png',
      'Pendaftaran (Selesai) -> Tes Dasar (Selesai) -> Uji Bengkel & Wawancara (Berlangsung) -> Pengumuman',
      'Periode pendaftaran telah berakhir. Silakan cek status progres tahapan seleksi Anda pada halaman Aplikasi Saya.',
      '[]'::jsonb,
      FALSE,
      NOW() - INTERVAL '28 days', NOW() - INTERVAL '4 days', 'published', NOW() - INTERVAL '28 days', NULL,
      TRUE, v_seed_user_id
    ) ON CONFLICT (id) DO NOTHING;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_positions WHERE recruitment_period_id = v_period_id AND title = 'Engine & Drivetrain Engineer') THEN
      INSERT INTO public.recruitment_positions (recruitment_period_id, title, description, requirements, quota) VALUES
      (v_period_id, 'Engine & Drivetrain Engineer', 'Divisi: Powertrain. Melakukan riset optimasi mesin pembakaran dalam efisiensi tinggi serta sistem transmisi ringan. Komitmen waktu: 10–14 jam/minggu.', 'Memahami prinsip kerja mesin dan transmisi; siap melakukan pengujian intensif di bengkel.', 5),
      (v_period_id, 'Vehicle Dynamics & Suspension', 'Divisi: Chassis & Dynamics. Merancang sistem kemudi, pengereman, dan geometri suspensi untuk meminimalkan hambatan gulir. Komitmen waktu: 10–12 jam/minggu.', 'Menguasai dasar mekanika teknik dan CAD; teliti dalam pengukuran presisi.', 5),
      (v_period_id, 'Finance, Logistics & Sponsorship', 'Divisi: Non-Technical. Mengelola penganggaran tim kompetisi internasional, pengadaan komponen, dan hubungan sponsor. Komitmen waktu: 7–9 jam/minggu.', 'Rapi dalam pencatatan keuangan/logistik dan berpengalaman dalam penyusunan proposal sponsorship.', 4);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_stages WHERE recruitment_period_id = v_period_id) THEN
      INSERT INTO public.recruitment_stages (recruitment_period_id, name, description, sequence_order, start_date, end_date, applicant_visible_status) VALUES
      (v_period_id, 'Seleksi Berkas & Tes Tertulis', 'Penilaian portofolio dan tes pemahaman dasar.', 1, NOW() - INTERVAL '28 days', NOW() - INTERVAL '4 days', 'Selesai'),
      (v_period_id, 'Uji Bengkel & Wawancara Akhir', 'Evaluasi praktik kerja tim dan komitmen riset.', 2, NOW() - INTERVAL '3 days', NOW() + INTERVAL '4 days', 'Sedang Berlangsung'),
      (v_period_id, 'Pengumuman Anggota Baru', 'Publikasi nama anggota terpilih.', 3, NOW() + INTERVAL '6 days', NOW() + INTERVAL '7 days', 'Terjadwal');
    END IF;
  END IF;

  -- ============================================================================
  -- 12. CLOSED: JMMI Staff Recruitment (jmmi-its)
  -- ============================================================================
  SELECT id INTO v_org_id FROM public.organizations WHERE slug = 'jmmi-its' LIMIT 1;
  IF v_org_id IS NOT NULL THEN
    v_period_id := '30000000-0000-4000-8000-000000000012';
    INSERT INTO public.recruitment_periods (
      id, organization_id, title, description, banner_url,
      selection_timeline, application_instructions, faqs, allow_multiple_positions,
      registration_open_at, registration_close_at, recruitment_status, published_at, results_published_at,
      is_demo, created_by
    ) VALUES (
      v_period_id, v_org_id,
      'JMMI ITS Staff Recruitment 2026/2027',
      'Simulasi rekrutmen pengurus Jamaah Masjid Manarul Ilmi (JMMI) ITS untuk program pembinaan keislaman, syiar kreatif, layanan sosial, dan pengelolaan kegiatan masjid kampus.' || E'\n\nPeriode rekrutmen ini telah selesai dan hasil seleksi telah diumumkan.',
      '/logos/jmmi-its.png',
      'Pendaftaran -> Wawancara Ta''aruf -> Pengumuman (Selesai)',
      'Periode pendaftaran ini sudah ditutup. Nantikan pembukaan rekrutmen periode berikutnya.',
      '[]'::jsonb,
      TRUE,
      NOW() - INTERVAL '60 days', NOW() - INTERVAL '30 days', 'closed', NOW() - INTERVAL '60 days', NOW() - INTERVAL '10 days',
      TRUE, v_seed_user_id
    ) ON CONFLICT (id) DO NOTHING;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_positions WHERE recruitment_period_id = v_period_id AND title = 'Staf Departemen Syiar & Dakwah') THEN
      INSERT INTO public.recruitment_positions (recruitment_period_id, title, description, requirements, quota) VALUES
      (v_period_id, 'Staf Departemen Syiar & Dakwah', 'Divisi: Syiar & Kajian. Menyelenggarakan kajian rutin kampus, diskusi keilmuan Islam, dan kegiatan Ramadan di ITS. Komitmen waktu: 5–6 jam/minggu.', 'Berakhlak baik, komunikatif, dan memiliki semangat melayani jamaah kampus.', 10),
      (v_period_id, 'Staf Pelayanan Sosial & Kemasjidan', 'Divisi: Sosial & Takmir. Mengelola program bakti sosial, santunan, dan kelancaran operasional ibadah harian masjid. Komitmen waktu: 5–6 jam/minggu.', 'Amanah, cekatan dalam koordinasi logistik, dan peduli terhadap kegiatan sosial.', 10),
      (v_period_id, 'Staf Media & Kreatif Syiar', 'Divisi: Media Center. Memproduksi konten dakwah visual, poster kajian, serta siaran langsung kegiatan masjid. Komitmen waktu: 4–6 jam/minggu.', 'Menguasai desain grafis atau editing video dasar serta memahami etika publikasi.', 6);
    END IF;
  END IF;

  -- ============================================================================
  -- 13. CLOSED: HIMATEKKOM Staff Recruitment (himatekkom-its)
  -- ============================================================================
  SELECT id INTO v_org_id FROM public.organizations WHERE slug = 'himatekkom-its' LIMIT 1;
  IF v_org_id IS NOT NULL THEN
    v_period_id := '30000000-0000-4000-8000-000000000013';
    INSERT INTO public.recruitment_periods (
      id, organization_id, title, description, banner_url,
      selection_timeline, application_instructions, faqs, allow_multiple_positions,
      registration_open_at, registration_close_at, recruitment_status, published_at, results_published_at,
      is_demo, created_by
    ) VALUES (
      v_period_id, v_org_id,
      'HIMATEKKOM ITS Staff Recruitment',
      'Simulasi rekrutmen staf Himpunan Mahasiswa Teknik Komputer (HIMATEKKOM) ITS untuk menggerakkan kegiatan keprofesian, pengembangan minat bakat, dan advokasi mahasiswa Teknik Komputer.' || E'\n\nPeriode pendaftaran telah ditutup dan seluruh rangkaian seleksi telah selesai.',
      '/logos/its-official.png',
      'Pendaftaran -> Wawancara Departemen -> Pengumuman (Selesai)',
      'Pendaftaran telah ditutup.',
      '[]'::jsonb,
      TRUE,
      NOW() - INTERVAL '50 days', NOW() - INTERVAL '22 days', 'closed', NOW() - INTERVAL '50 days', NOW() - INTERVAL '5 days',
      TRUE, v_seed_user_id
    ) ON CONFLICT (id) DO NOTHING;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_positions WHERE recruitment_period_id = v_period_id AND title = 'Staf Riset & Teknologi (RISTEK)') THEN
      INSERT INTO public.recruitment_positions (recruitment_period_id, title, description, requirements, quota) VALUES
      (v_period_id, 'Staf Riset & Teknologi (RISTEK)', 'Divisi: RISTEK. Mengadakan workshop embedded systems, persiapan kompetisi GEMASTIK, dan bank materi kuliah Teknik Komputer. Komitmen waktu: 5–7 jam/minggu.', 'Mahasiswa aktif Teknik Komputer ITS; antusias dalam pengembangan proyek perangkat keras/lunak.', 8),
      (v_period_id, 'Staf Hubungan Luar & Alumni', 'Divisi: HUBLU. Menjalin relasi dengan alumni Teknik Komputer dan mitra industri IT untuk program berbagi karier. Komitmen waktu: 4–6 jam/minggu.', 'Komunikatif dan rapi dalam menjalin korespondensi profesional.', 6),
      (v_period_id, 'Staf Informasi & Komunikasi (MEDINFO)', 'Divisi: MEDINFO. Mengelola portal informasi himpunan, desain konten media sosial, dan dokumentasi kegiatan. Komitmen waktu: 4–6 jam/minggu.', 'Kreatif dalam desain grafis dan penulisan konten informatif.', 6);
    END IF;
  END IF;

  -- ============================================================================
  -- 14. CLOSED: PLH SIKLUS Recruitment (plh-siklus-its)
  -- ============================================================================
  SELECT id INTO v_org_id FROM public.organizations WHERE slug = 'plh-siklus-its' LIMIT 1;
  IF v_org_id IS NOT NULL THEN
    v_period_id := '30000000-0000-4000-8000-000000000014';
    INSERT INTO public.recruitment_periods (
      id, organization_id, title, description, banner_url,
      selection_timeline, application_instructions, faqs, allow_multiple_positions,
      registration_open_at, registration_close_at, recruitment_status, published_at, results_published_at,
      is_demo, created_by
    ) VALUES (
      v_period_id, v_org_id,
      'PLH SIKLUS ITS Diklatsar & Recruitment',
      'Simulasi rekrutmen dan Pendidikan Latihan Dasar (Diklatsar) Pencinta Lingkungan Hidup SIKLUS ITS untuk pengembangan kegiatan alam bebas, konservasi, dan kepedulian lingkungan.' || E'\n\nPeriode pendaftaran telah ditutup.',
      '/logos/plh-siklus-its.png',
      'Pendaftaran -> Pemeriksaan Fisik -> Diklatsar -> Pengukuhan (Selesai)',
      'Pendaftaran telah berakhir untuk angkatan ini.',
      '[]'::jsonb,
      FALSE,
      NOW() - INTERVAL '45 days', NOW() - INTERVAL '18 days', 'closed', NOW() - INTERVAL '45 days', NOW() - INTERVAL '3 days',
      TRUE, v_seed_user_id
    ) ON CONFLICT (id) DO NOTHING;

    IF NOT EXISTS (SELECT 1 FROM public.recruitment_positions WHERE recruitment_period_id = v_period_id AND title = 'Divisi Gunung Hutan & Navigasi Darat') THEN
      INSERT INTO public.recruitment_positions (recruitment_period_id, title, description, requirements, quota) VALUES
      (v_period_id, 'Divisi Gunung Hutan & Navigasi Darat', 'Divisi: Gunung Hutan. Mempelajari manajemen perjalanan alam bebas, navigasi peta-kompas, dan survival dasar. Komitmen waktu: 6–8 jam/minggu.', 'Fisik sehat, disiplin terhadap prosedur keselamatan alam bebas, dan siap berlatih di alam terbuka.', 10),
      (v_period_id, 'Divisi Konservasi & Pengabdian Masyarakat', 'Divisi: Konservasi. Menjalankan program penanaman pohon, edukasi lingkungan desa binaan, dan pemantauan kawasan lindung. Komitmen waktu: 5–7 jam/minggu.', 'Peduli terhadap pelestarian lingkungan dan mampu bekerja sama dengan masyarakat lokal.', 8),
      (v_period_id, 'Divisi Logistik & Peralatan Alam Bebas', 'Divisi: Logistik. Mengelola inventaris peralatan pendakian, perawatan perlengkapan tim, dan manajemen keselamatan alat. Komitmen waktu: 4–6 jam/minggu.', 'Teliti, bertanggung jawab terhadap aset organisasi, dan terorganisir.', 5);
    END IF;
  END IF;

END $$;

