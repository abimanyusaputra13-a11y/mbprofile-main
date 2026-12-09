-- ==============================================================================
-- Phase 2 Seed: Real ITS Student Organizations (Kantin MB Directory)
-- ==============================================================================
-- Prerequisites:
--   1. Migrations phase1, phase2, phase3, phase4 must already be applied.
--   2. At least one user must exist in auth.users (used as created_by).
--   3. Run as postgres / service_role (e.g. Supabase SQL Editor) so triggers
--      and RLS allow seeding verified + published directory records.
--
-- Idempotency:
--   - Uses ON CONFLICT (slug) DO NOTHING on public.organizations.
--   - Checks existing activities by (organization_id, title) before inserting.
-- ==============================================================================

DO $$
DECLARE
  v_seed_user_id UUID;
  v_org_id UUID;
BEGIN
  SELECT id INTO v_seed_user_id FROM auth.users ORDER BY created_at ASC LIMIT 1;
  IF v_seed_user_id IS NULL THEN
    RAISE EXCEPTION 'No user found in auth.users. Create at least one user in Supabase Auth before running this seed.';
  END IF;

  -- 1. BEM ITS
  INSERT INTO public.organizations (
    name, slug, short_description, full_description,
    category, organization_type, campus,
    instagram_url, website_url,
    verification_status, publication_status, verified_at, verified_by, created_by
  ) VALUES (
    'BEM ITS (Badan Eksekutif Mahasiswa ITS)',
    'bem-its',
    'Lembaga eksekutif tertinggi tingkat institut di Keluarga Mahasiswa (KM) ITS yang mengoordinasikan kegiatan kemahasiswaan dan menyalurkan aspirasi mahasiswa.',
    'Badan Eksekutif Mahasiswa Institut Teknologi Sepuluh Nopember (BEM ITS) merupakan lembaga eksekutif tertinggi di tingkat institut dalam Keluarga Mahasiswa (KM) ITS. BEM ITS berperan mengoordinasikan program kerja kemahasiswaan lintas fakultas, mengelola sistem kemahasiswaan, serta menampung dan menyalurkan aspirasi dari BEM Fakultas dan Himpunan Mahasiswa Departemen (HIMA). Selain itu, BEM ITS menjadi wadah pengembangan soft skills kepemimpinan, manajemen acara, komunikasi, serta kajian isu strategis sosial, politik, dan hukum di tingkat nasional maupun internasional.' || E'\n\nSumber: https://www.its.ac.id',
    'Biro & Lembaga',
    'student_union',
    'ITS Sukolilo',
    'https://www.instagram.com/bem_its/',
    'https://www.its.ac.id',
    'verified',
    'published',
    NOW(),
    v_seed_user_id,
    v_seed_user_id
  )
  ON CONFLICT (slug) DO NOTHING;

  -- 2. DPM ITS
  INSERT INTO public.organizations (
    name, slug, short_description, full_description,
    category, organization_type, campus,
    instagram_url, website_url,
    verification_status, publication_status, verified_at, verified_by, created_by
  ) VALUES (
    'DPM ITS (Dewan Perwakilan Mahasiswa ITS)',
    'dpm-its',
    'Lembaga legislatif tertinggi di tingkat institut yang merepresentasikan mahasiswa ITS, mengawasi kinerja BEM ITS, dan menyusun produk hukum KM ITS.',
    'Dewan Perwakilan Mahasiswa Institut Teknologi Sepuluh Nopember (DPM ITS) adalah lembaga legislatif tertinggi dalam struktur Keluarga Mahasiswa (KM) ITS. DPM ITS menjalankan fungsi pengawasan terhadap kinerja eksekutif (BEM ITS), menampung dan memperjuangkan aspirasi mahasiswa, mengesahkan peraturan dan produk hukum KM ITS, serta menyelenggarakan forum permusyawaratan mahasiswa seperti Kongres ITS dan Musyawarah Mahasiswa.' || E'\n\nSumber: https://www.its.ac.id',
    'Biro & Lembaga',
    'student_union',
    'ITS Sukolilo',
    'https://www.instagram.com/dpm_its/',
    'https://www.its.ac.id',
    'verified',
    'published',
    NOW(),
    v_seed_user_id,
    v_seed_user_id
  )
  ON CONFLICT (slug) DO NOTHING;

  -- 3. Mahkamah Mahasiswa ITS
  INSERT INTO public.organizations (
    name, slug, short_description, full_description,
    category, organization_type, campus,
    website_url,
    verification_status, publication_status, verified_at, verified_by, created_by
  ) VALUES (
    'Mahkamah Mahasiswa ITS',
    'mahkamah-mahasiswa-its',
    'Lembaga yudikatif tertinggi di Keluarga Mahasiswa (KM) ITS yang menegakkan konstitusi dan menyelesaikan sengketa kelembagaan.',
    'Mahkamah Mahasiswa (MM) ITS merupakan pemegang kekuasaan kehakiman dan lembaga yudikatif tertinggi di lingkungan Keluarga Mahasiswa (KM) ITS. MM ITS bersifat normatif dan bertugas menegakkan Konstitusi Dasar KM ITS beserta aturan turunannya, memberikan penafsiran konstitusi apabila terjadi perbedaan pemahaman atau konflik antarlembaga kemahasiswaan, serta mengadili pelanggaran konstitusi baik secara personal maupun kelembagaan.' || E'\n\nSumber: https://www.its.ac.id',
    'Biro & Lembaga',
    'student_union',
    'ITS Sukolilo',
    'https://www.its.ac.id',
    'verified',
    'published',
    NOW(),
    v_seed_user_id,
    v_seed_user_id
  )
  ON CONFLICT (slug) DO NOTHING;

  -- 4. BMSA ITS (Himpunan Mahasiswa Manajemen Bisnis ITS)
  INSERT INTO public.organizations (
    name, slug, short_description, full_description,
    category, organization_type, campus,
    website_url,
    verification_status, publication_status, verified_at, verified_by, created_by
  ) VALUES (
    'BMSA ITS (Business Management Student Association)',
    'bmsa-its',
    'Himpunan Mahasiswa Departemen Manajemen Bisnis ITS yang mewadahi pengembangan keilmuan bisnis, kewirausahaan, dan karier mahasiswa.',
    'Business Management Student Association (BMSA) adalah Himpunan Mahasiswa Departemen Manajemen Bisnis ITS (Fakultas Desain Kreatif dan Bisnis Digital / FDKBD) yang diresmikan oleh KM ITS pada 14 Juli 2014. BMSA berfungsi sebagai penghubung antara mahasiswa dan departemen serta menjadi role model organisasi mahasiswa berbasis kewirausahaan di Indonesia. Program unggulannya meliputi MANIFEST (Manajemen Bisnis Festival), inkubator bisnis (Improve), pelatihan kepemimpinan LKMM-TD, kunjungan perusahaan, dan Career Class.' || E'\n\nSumber: https://www.its.ac.id',
    'Himpunan Mahasiswa',
    'student_union',
    'ITS Sukolilo',
    'https://www.its.ac.id',
    'verified',
    'published',
    NOW(),
    v_seed_user_id,
    v_seed_user_id
  )
  ON CONFLICT (slug) DO NOTHING;

  -- 5. HIMATEKKOM ITS
  INSERT INTO public.organizations (
    name, slug, short_description, full_description,
    category, organization_type, campus,
    instagram_url, website_url,
    verification_status, publication_status, verified_at, verified_by, created_by
  ) VALUES (
    'HIMATEKKOM ITS',
    'himatekkom-its',
    'Himpunan Mahasiswa Teknik Komputer ITS (FTEIC) yang berfokus pada pengembangan keprofesian, keilmiahan, dan inovasi teknologi komputer.',
    'Himpunan Mahasiswa Teknik Komputer (HIMATEKKOM) ITS merupakan organisasi kemahasiswaan tingkat departemen di bawah naungan Departemen Teknik Komputer, Fakultas Teknologi Elektro dan Informatika Cerdas (FTEIC) ITS. HIMATEKKOM menjadi wadah pemersatu sivitas akademika Teknik Komputer dalam pengembangan keprofesian, riset dan keilmiahan, minat bakat, serta inovasi rekayasa sistem komputer dan teknologi informasi.' || E'\n\nSumber: https://www.its.ac.id',
    'Himpunan Mahasiswa',
    'student_union',
    'ITS Sukolilo',
    'https://www.instagram.com/himatekkomits/',
    'https://www.its.ac.id',
    'verified',
    'published',
    NOW(),
    v_seed_user_id,
    v_seed_user_id
  )
  ON CONFLICT (slug) DO NOTHING;

  -- 6. Pusat Robotika ITS (ITS Robotics)
  INSERT INTO public.organizations (
    name, slug, short_description, full_description,
    category, organization_type, campus,
    website_url,
    verification_status, publication_status, verified_at, verified_by, created_by
  ) VALUES (
    'Pusat Robotika ITS (ITS Robotics)',
    'pusat-robotika-its',
    'Pusat riset dan tim robotika multidisiplin ITS yang mengembangkan robot humanoid, pemadam api, dan SAR untuk kompetisi nasional dan internasional.',
    'Pusat Robotika ITS (ITS Robotics Center) didirikan pada akhir 2009 dan diresmikan pada 14 Desember 2010 sebagai pusat unggulan riset robotika, otomasi, dan sistem cerdas lintas departemen di ITS. Pusat ini menaungi berbagai tim robot mahasiswa berprestasi internasional, termasuk tim robot humanoid, robot pemadam api, dan robot SAR (Search and Rescue), yang secara konsisten mewakili Indonesia di Kontes Robot Indonesia (KRI) dan ajang robotika dunia.' || E'\n\nSumber: https://www.its.ac.id',
    'Laboratorium & Riset',
    'laboratory',
    'ITS Sukolilo',
    'https://www.its.ac.id',
    'verified',
    'published',
    NOW(),
    v_seed_user_id,
    v_seed_user_id
  )
  ON CONFLICT (slug) DO NOTHING;

  -- 7. Anargya ITS EV Team
  INSERT INTO public.organizations (
    name, slug, short_description, full_description,
    category, organization_type, campus,
    instagram_url, website_url,
    verification_status, publication_status, verified_at, verified_by, created_by
  ) VALUES (
    'Anargya ITS EV Team',
    'anargya-its-ev-team',
    'Tim riset mobil balap formula listrik mahasiswa ITS di bawah naungan PUI-SKO ITS yang berkompetisi di ajang Formula SAE / Formula Student.',
    'Anargya ITS EV Team adalah tim riset mahasiswa ITS yang berfokus pada perancangan, manufaktur, dan pengujian mobil balap formula bertenaga listrik (Formula Electric Vehicle). Beroperasi di bawah Pusat Unggulan Iptek Sistem Kontrol Otomotif (PUI-SKO) ITS, Anargya secara aktif berkompetisi di ajang bergengsi internasional seperti Formula SAE Japan dan Formula Student, serta meraih penghargaan di bidang desain dan pemodelan kendaraan listrik.' || E'\n\nSumber: https://www.anargyaits.com & https://www.its.ac.id',
    'Laboratorium & Riset',
    'laboratory',
    'ITS Sukolilo',
    'https://www.instagram.com/anargya.its/',
    'https://www.anargyaits.com',
    'verified',
    'published',
    NOW(),
    v_seed_user_id,
    v_seed_user_id
  )
  ON CONFLICT (slug) DO NOTHING;

  -- 8. Antasena ITS Team
  INSERT INTO public.organizations (
    name, slug, short_description, full_description,
    category, organization_type, campus,
    instagram_url, website_url,
    verification_status, publication_status, verified_at, verified_by, created_by
  ) VALUES (
    'Antasena ITS Team',
    'antasena-its-team',
    'Tim riset mobil hidrogen pertama di Indonesia dari ITS yang berfokus pada teknologi fuel cell nol emisi dan kompetisi Shell Eco-marathon.',
    'Didirikan pada tahun 2010, Antasena ITS Team merupakan tim riset mobil berbahan bakar hidrogen pertama di Indonesia. Tim ini berfokus pada pengembangan kendaraan ramah lingkungan nol emisi berbasis teknologi hydrogen fuel cell. Antasena secara rutin mewakili Indonesia di ajang Shell Eco-marathon tingkat Asia-Pasifik dan global pada kategori Prototype Hydrogen Fuel Cell serta berbagai penghargaan inovasi teknis.' || E'\n\nSumber: https://www.antasenaits.com & https://www.its.ac.id',
    'Laboratorium & Riset',
    'laboratory',
    'ITS Sukolilo',
    'https://www.instagram.com/antasena_its/',
    'https://www.antasenaits.com',
    'verified',
    'published',
    NOW(),
    v_seed_user_id,
    v_seed_user_id
  )
  ON CONFLICT (slug) DO NOTHING;

  -- 9. Nogogeni ITS Team
  INSERT INTO public.organizations (
    name, slug, short_description, full_description,
    category, organization_type, campus,
    instagram_url, website_url,
    verification_status, publication_status, verified_at, verified_by, created_by
  ) VALUES (
    'Nogogeni ITS Team',
    'nogogeni-its-team',
    'Tim riset kendaraan hemat energi ITS (listrik dan etanol) yang berprestasi di Kontes Mobil Hemat Energi (KMHE) kategori Urban Concept.',
    'Dibentuk pada tahun 2011, Nogogeni ITS Team adalah tim riset mahasiswa ITS yang merancang dan membangun kendaraan hemat energi pada kategori kendaraan listrik (EV) maupun motor pembakaran dalam/etanol. Tim ini dikenal konsisten meraih podium juara pada ajang Kontes Mobil Hemat Energi (KMHE) tingkat nasional melalui desain kendaraan Urban Concept yang ringan dan efisien.' || E'\n\nSumber: https://www.nogogeniits.com & https://www.its.ac.id',
    'Laboratorium & Riset',
    'laboratory',
    'ITS Sukolilo',
    'https://www.instagram.com/nogogeni_its/',
    'https://www.nogogeniits.com',
    'verified',
    'published',
    NOW(),
    v_seed_user_id,
    v_seed_user_id
  )
  ON CONFLICT (slug) DO NOTHING;

  -- 10. ITS Team Sapuangin
  INSERT INTO public.organizations (
    name, slug, short_description, full_description,
    category, organization_type, campus,
    instagram_url, website_url,
    verification_status, publication_status, verified_at, verified_by, created_by
  ) VALUES (
    'ITS Team Sapuangin',
    'its-team-sapuangin',
    'Tim riset mobil hemat energi Urban Concept dan Formula ITS dengan rekor prestasi juara beruntun di Shell Eco-marathon Asia-Pasifik dan global.',
    'ITS Team Sapuangin merupakan tim riset otomotif mahasiswa ITS yang berfokus pada pengembangan mobil hemat energi (Urban Concept) dan mobil formula berkelanjutan. Sapuangin telah menorehkan berbagai gelar juara dan rekor efisiensi bahan bakar di ajang Shell Eco-marathon (SEM) tingkat Asia-Pasifik maupun global serta kompetisi internasional lainnya.' || E'\n\nSumber: https://www.itsteamsapuangin.com & https://www.its.ac.id',
    'Laboratorium & Riset',
    'laboratory',
    'ITS Sukolilo',
    'https://www.instagram.com/itsteamsapuangin/',
    'https://www.itsteamsapuangin.com',
    'verified',
    'published',
    NOW(),
    v_seed_user_id,
    v_seed_user_id
  )
  ON CONFLICT (slug) DO NOTHING;

  -- 11. Spektronics ITS
  INSERT INTO public.organizations (
    name, slug, short_description, full_description,
    category, organization_type, campus,
    instagram_url, website_url,
    verification_status, publication_status, verified_at, verified_by, created_by
  ) VALUES (
    'Spektronics ITS',
    'spektronics-its',
    'Tim riset Chem-E-Car ITS yang merancang kendaraan prototipe berbasis reaksi kimia presisi dan menjadi tim ASEAN pertama juara di Amerika Serikat.',
    'Spektronics ITS adalah tim riset mahasiswa ITS yang mengembangkan Chem-E-Car, yaitu kendaraan prototipe bertenaga reaksi kimia yang dirancang untuk menempuh jarak target secara presisi dengan memadukan teknik kimia, mekanika, dan sistem kontrol. Spektronics tercatat sebagai pelopor dan tim ASEAN pertama yang berhasil menjuarai kompetisi Chem-E-Car internasional di Amerika Serikat serta rutin berprestasi di tingkat nasional.' || E'\n\nSumber: https://www.its.ac.id',
    'Laboratorium & Riset',
    'laboratory',
    'ITS Sukolilo',
    'https://www.instagram.com/spektronicsits/',
    'https://www.its.ac.id',
    'verified',
    'published',
    NOW(),
    v_seed_user_id,
    v_seed_user_id
  )
  ON CONFLICT (slug) DO NOTHING;

  -- 12. Maritime Challenge ITS
  INSERT INTO public.organizations (
    name, slug, short_description, full_description,
    category, organization_type, campus,
    website_url,
    verification_status, publication_status, verified_at, verified_by, created_by
  ) VALUES (
    'Maritime Challenge ITS',
    'maritime-challenge-its',
    'Unit Kegiatan Mahasiswa (UKM) ITS di bidang kemaritiman, ilmu kepelautan (seamanship), pembangunan kapal, dan warisan maritim.',
    'Maritime Challenge (MC) ITS adalah Unit Kegiatan Mahasiswa yang bergerak di bidang kemaritiman, kepelautan (seamanship), pembuatan kapal tradisional/replika (boat building), dan pelestarian warisan maritim. Berawal dari tim perwakilan Indonesia pada Atlantic Challenge International menggunakan kapal replika Yole de Bantry, UKM ini aktif membina keterampilan bahari, mengikuti kejuaraan dayung/layar internasional, serta menginisiasi Indonesia Maritime Challenge (IMC).' || E'\n\nSumber: https://www.its.ac.id/smartecocampus/maritime-challenge/',
    'Unit Kegiatan Mahasiswa',
    'club',
    'ITS Sukolilo',
    'https://www.its.ac.id/smartecocampus/maritime-challenge/',
    'verified',
    'published',
    NOW(),
    v_seed_user_id,
    v_seed_user_id
  )
  ON CONFLICT (slug) DO NOTHING;

  -- 13. SRE ITS
  INSERT INTO public.organizations (
    name, slug, short_description, full_description,
    category, organization_type, campus,
    website_url,
    verification_status, publication_status, verified_at, verified_by, created_by
  ) VALUES (
    'SRE ITS (Society of Renewable Energy ITS)',
    'sre-its',
    'Student chapter energi terbarukan di ITS yang berfokus pada transisi energi bersih, riset teknologi surya, dan edukasi keberlanjutan.',
    'Society of Renewable Energy (SRE) ITS adalah organisasi mahasiswa berbasis student chapter yang berfokus pada isu energi terbarukan, keberlanjutan, dan transisi energi bersih. SRE ITS aktif mengembangkan inovasi teknologi ramah lingkungan terapan—seperti teknologi pengering bertenaga surya bagi UMKM—serta menyelenggarakan seminar, kajian energi, dan program edukasi bagi generasi muda.' || E'\n\nSumber: https://www.its.ac.id/smartecocampus/sre/ & https://www.sre-its.com',
    'Komunitas Akademik',
    'community',
    'ITS Sukolilo',
    'https://www.its.ac.id/smartecocampus/sre/',
    'verified',
    'published',
    NOW(),
    v_seed_user_id,
    v_seed_user_id
  )
  ON CONFLICT (slug) DO NOTHING;

  -- 14. JMMI ITS
  INSERT INTO public.organizations (
    name, slug, short_description, full_description,
    category, organization_type, campus,
    instagram_url, website_url,
    verification_status, publication_status, verified_at, verified_by, created_by
  ) VALUES (
    'JMMI ITS (Jamaah Masjid Manarul Ilmi ITS)',
    'jmmi-its',
    'Lembaga Dakwah Kampus pusat di ITS yang berpusat di Masjid Manarul Ilmi dengan program pembinaan keislaman dan pengabdian masyarakat.',
    'Jamaah Masjid Manarul Ilmi (JMMI) ITS merupakan Lembaga Dakwah Kampus (LDK) tingkat institut yang berpusat di Masjid Manarul Ilmi ITS. JMMI mewadahi pembinaan keislaman dan karakter mahasiswa melalui berbagai program unggulan seperti Ramadan di Kampus (RDK), ITS Mengaji, ITS Cinta Subuh, mentoring keagamaan, serta aksi pengabdian masyarakat seperti JMMI Mengajar.' || E'\n\nSumber: https://www.jmmi-its.com & https://www.its.ac.id',
    'Unit Kegiatan Mahasiswa',
    'club',
    'ITS Sukolilo',
    'https://www.instagram.com/jmmi.its/',
    'https://www.jmmi-its.com',
    'verified',
    'published',
    NOW(),
    v_seed_user_id,
    v_seed_user_id
  )
  ON CONFLICT (slug) DO NOTHING;

  -- 15. KPPL ITS
  INSERT INTO public.organizations (
    name, slug, short_description, full_description,
    category, organization_type, campus,
    website_url,
    verification_status, publication_status, verified_at, verified_by, created_by
  ) VALUES (
    'KPPL ITS (Kelompok Pecinta dan Pemerhati Lingkungan)',
    'kppl-its',
    'Komunitas pemerhati lingkungan di bawah naungan HMTL Teknik Lingkungan ITS yang fokus pada keprofesian dan isu-isu lingkungan hidup.',
    'Kelompok Pecinta dan Pemerhati Lingkungan (KPPL) ITS adalah komunitas mahasiswa di bawah naungan Himpunan Mahasiswa Teknik Lingkungan (HMTL) Fakultas Teknik Sipil, Perencanaan, dan Kebumian (FTSPK) ITS. KPPL berfokus pada pengembangan keprofesian teknik lingkungan, kajian responsif terhadap isu-isu ekologis dan sanitasi, serta kaderisasi pemerhati lingkungan di kampus.' || E'\n\nSumber: https://www.its.ac.id',
    'Komunitas Akademik',
    'community',
    'ITS Sukolilo',
    'https://www.its.ac.id',
    'verified',
    'published',
    NOW(),
    v_seed_user_id,
    v_seed_user_id
  )
  ON CONFLICT (slug) DO NOTHING;

  -- 16. PLH SIKLUS ITS
  INSERT INTO public.organizations (
    name, slug, short_description, full_description,
    category, organization_type, campus,
    website_url,
    verification_status, publication_status, verified_at, verified_by, created_by
  ) VALUES (
    'PLH SIKLUS ITS',
    'plh-siklus-its',
    'Organisasi pencinta lingkungan hidup ITS sejak 1988 dengan spesialisasi konservasi alam, riset blue carbon, dan olahraga alam bebas.',
    'Pencinta Lingkungan Hidup (PLH) SIKLUS ITS berdiri sejak 1 Maret 1988 dengan fokus pada pelestarian lingkungan hidup dan olahraga alam bebas seperti gunung hutan, caving, panjat tebing, dan arung jeram. Selain ekspedisi alam, PLH SIKLUS aktif dalam riset lingkungan termasuk penghitungan jejak karbon dan program konservasi pesisir serta blue carbon seperti SIBECON.' || E'\n\nSumber: https://www.its.ac.id/smartecocampus/siklus/',
    'Unit Kegiatan Mahasiswa',
    'club',
    'ITS Sukolilo',
    'https://www.its.ac.id/smartecocampus/siklus/',
    'verified',
    'published',
    NOW(),
    v_seed_user_id,
    v_seed_user_id
  )
  ON CONFLICT (slug) DO NOTHING;

  -- 17. Kalpataru ITS
  INSERT INTO public.organizations (
    name, slug, short_description, full_description,
    category, organization_type, campus,
    website_url,
    verification_status, publication_status, verified_at, verified_by, created_by
  ) VALUES (
    'Kalpataru ITS',
    'kalpataru-its',
    'Komunitas mahasiswa pecinta alam di lingkungan Departemen Teknik Elektro ITS yang aktif dalam eksplorasi alam bebas dan pelestarian lingkungan.',
    'Kalpataru ITS merupakan komunitas mahasiswa pecinta alam yang berafiliasi dengan lingkungan Departemen Teknik Elektro ITS. Komunitas ini berfokus pada kegiatan eksplorasi alam bebas, pendidikan dasar kepecintaalaman, serta aksi kepedulian dan pelestarian ekosistem lingkungan hidup.' || E'\n\nSumber: https://www.its.ac.id',
    'Komunitas Minat & Bakat',
    'community',
    'ITS Sukolilo',
    'https://www.its.ac.id',
    'verified',
    'published',
    NOW(),
    v_seed_user_id,
    v_seed_user_id
  )
  ON CONFLICT (slug) DO NOTHING;

  -- 18. Mahagana ITS
  INSERT INTO public.organizations (
    name, slug, short_description, full_description,
    category, organization_type, campus,
    website_url,
    verification_status, publication_status, verified_at, verified_by, created_by
  ) VALUES (
    'Mahagana ITS (Mahasiswa Penanggulangan Bencana)',
    'mahagana-its',
    'Organisasi kerelawanan mahasiswa ITS di bawah Sosmas BEM ITS yang bergerak di bidang mitigasi risiko, riset, dan tanggap darurat bencana.',
    'Mahagana ITS (Mahasiswa Penanggulangan Bencana ITS) adalah organisasi kerelawanan mahasiswa di bawah koordinasi Departemen Sosial Masyarakat (Sosmas) BEM ITS. Mahagana berfokus pada penanggulangan bencana, mitigasi risiko kebencanaan, pelatihan kesiapsiagaan relawan, kajian kebencanaan, serta aksi tanggap darurat dan kemanusiaan di lapangan.' || E'\n\nSumber: https://www.its.ac.id',
    'Komunitas Minat & Bakat',
    'community',
    'ITS Sukolilo',
    'https://www.its.ac.id',
    'verified',
    'published',
    NOW(),
    v_seed_user_id,
    v_seed_user_id
  )
  ON CONFLICT (slug) DO NOTHING;

  -- Seed representative programs/achievements in organization_activities (idempotent)
  FOR v_org_id IN
    SELECT id FROM public.organizations WHERE slug = 'bmsa-its'
  LOOP
    INSERT INTO public.organization_activities (organization_id, title, activity_type, description, is_published, created_by)
    SELECT v_org_id, 'MANIFEST (Manajemen Bisnis Festival)', 'event', 'Kompetisi business plan tingkat nasional bagi siswa SMA/sederajat yang diselenggarakan oleh BMSA ITS.', TRUE, v_seed_user_id
    WHERE NOT EXISTS (SELECT 1 FROM public.organization_activities WHERE organization_id = v_org_id AND title = 'MANIFEST (Manajemen Bisnis Festival)');
  END LOOP;

  FOR v_org_id IN
    SELECT id FROM public.organizations WHERE slug = 'its-team-sapuangin'
  LOOP
    INSERT INTO public.organization_activities (organization_id, title, activity_type, description, is_published, created_by)
    SELECT v_org_id, 'Prestasi Shell Eco-marathon Asia-Pacific', 'achievement', 'Meraih berbagai gelar juara efisiensi bahan bakar pada kategori Urban Concept di ajang Shell Eco-marathon.', TRUE, v_seed_user_id
    WHERE NOT EXISTS (SELECT 1 FROM public.organization_activities WHERE organization_id = v_org_id AND title = 'Prestasi Shell Eco-marathon Asia-Pacific');
  END LOOP;

  FOR v_org_id IN
    SELECT id FROM public.organizations WHERE slug = 'antasena-its-team'
  LOOP
    INSERT INTO public.organization_activities (organization_id, title, activity_type, description, is_published, created_by)
    SELECT v_org_id, 'Shell Eco-marathon Prototype Hydrogen Fuel Cell', 'achievement', 'Tim riset mobil hidrogen pertama di Indonesia yang berkompetisi dan meraih penghargaan internasional di Shell Eco-marathon.', TRUE, v_seed_user_id
    WHERE NOT EXISTS (SELECT 1 FROM public.organization_activities WHERE organization_id = v_org_id AND title = 'Shell Eco-marathon Prototype Hydrogen Fuel Cell');
  END LOOP;

  FOR v_org_id IN
    SELECT id FROM public.organizations WHERE slug = 'spektronics-its'
  LOOP
    INSERT INTO public.organization_activities (organization_id, title, activity_type, description, is_published, created_by)
    SELECT v_org_id, 'Kompetisi Chem-E-Car Internasional', 'achievement', 'Pelopor dan tim ASEAN pertama yang memenangkan kompetisi Chem-E-Car di Amerika Serikat.', TRUE, v_seed_user_id
    WHERE NOT EXISTS (SELECT 1 FROM public.organization_activities WHERE organization_id = v_org_id AND title = 'Kompetisi Chem-E-Car Internasional');
  END LOOP;

  FOR v_org_id IN
    SELECT id FROM public.organizations WHERE slug = 'jmmi-its'
  LOOP
    INSERT INTO public.organization_activities (organization_id, title, activity_type, description, is_published, created_by)
    SELECT v_org_id, 'Ramadan di Kampus (RDK) & JMMI Mengajar', 'program', 'Program pembinaan keislaman, kajian kampus, serta pengabdian masyarakat di sekitar kampus ITS.', TRUE, v_seed_user_id
    WHERE NOT EXISTS (SELECT 1 FROM public.organization_activities WHERE organization_id = v_org_id AND title = 'Ramadan di Kampus (RDK) & JMMI Mengajar');
  END LOOP;

  FOR v_org_id IN
    SELECT id FROM public.organizations WHERE slug = 'plh-siklus-its'
  LOOP
    INSERT INTO public.organization_activities (organization_id, title, activity_type, description, is_published, created_by)
    SELECT v_org_id, 'SIBECON & Konservasi Blue Carbon', 'program', 'Program riset penghitungan karbon dan konservasi ekosistem pesisir yang diinisiasi oleh PLH SIKLUS ITS.', TRUE, v_seed_user_id
    WHERE NOT EXISTS (SELECT 1 FROM public.organization_activities WHERE organization_id = v_org_id AND title = 'SIBECON & Konservasi Blue Carbon');
  END LOOP;
END $$;

