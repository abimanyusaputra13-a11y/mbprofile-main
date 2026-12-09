'use client';

import React, { useState, useTransition } from 'react';
import { getPublicRecruitments } from '@/lib/actions/recruitment';
import { RecruitmentCard } from '@/components/cards/RecruitmentCard';
import { SearchInput } from '@/components/ui/SearchInput';
import { FilterSelect } from '@/components/ui/FilterSelect';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import { ORGANIZATION_CATEGORIES } from '@/types/organization';
import type { PublicRecruitmentItem } from '@/types/recruitment';
import { Briefcase, ChevronLeft, ChevronRight, Info } from 'lucide-react';

interface DirectoryClientProps {
  initialItems: PublicRecruitmentItem[];
  initialTotal: number;
  initialError?: string;
}

const PAGE_SIZE = 9;

export function DirectoryClient({
  initialItems,
  initialTotal,
  initialError,
}: DirectoryClientProps) {
  const [items, setItems] = useState<PublicRecruitmentItem[]>(initialItems);
  const [total, setTotal] = useState(initialTotal);
  const [error, setError] = useState<string | undefined>(initialError);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState<'all' | 'open' | 'upcoming' | 'in_progress' | 'closed'>('all');
  const [division, setDivision] = useState('');
  const [sort, setSort] = useState<'deadline_asc' | 'deadline_desc' | 'newest'>('deadline_asc');
  const [page, setPage] = useState(1);

  const [isPending, startTransition] = useTransition();

  const fetchList = (next: {
    search?: string;
    category?: string;
    status?: 'all' | 'open' | 'upcoming' | 'in_progress' | 'closed';
    division?: string;
    sort?: 'deadline_asc' | 'deadline_desc' | 'newest';
    page?: number;
  }) => {
    const query = {
      search: next.search ?? search,
      category: next.category ?? category,
      status: next.status ?? status,
      division: next.division ?? division,
      sort: next.sort ?? sort,
      page: next.page ?? 1,
      pageSize: PAGE_SIZE,
    };

    startTransition(async () => {
      const res = await getPublicRecruitments(query);
      setItems(res.items);
      setTotal(res.total);
      setError(res.error);
      setPage(query.page);
    });
  };

  const resetFilters = () => {
    setSearch('');
    setCategory('');
    setStatus('all');
    setDivision('');
    setSort('deadline_asc');
    fetchList({
      search: '',
      category: '',
      status: 'all',
      division: '',
      sort: 'deadline_asc',
      page: 1,
    });
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-5 border border-neutral-200/90 shadow-xs space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <SearchInput
            value={search}
            onChange={(val) => {
              setSearch(val);
              fetchList({ search: val, page: 1 });
            }}
            placeholder="Cari nama organisasi atau judul rekrutmen..."
          />
          <SearchInput
            value={division}
            onChange={(val) => {
              setDivision(val);
              fetchList({ division: val, page: 1 });
            }}
            placeholder="Filter berdasarkan divisi atau posisi (mis. PSDM, Media)..."
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <FilterSelect
            id="rec-filter-category"
            label="Kategori Organisasi"
            value={category}
            onChange={(val) => {
              setCategory(val);
              fetchList({ category: val, page: 1 });
            }}
            options={[
              { value: '', label: 'Semua Kategori' },
              ...ORGANIZATION_CATEGORIES.map((c) => ({ value: c, label: c })),
            ]}
          />
          <FilterSelect
            id="rec-filter-status"
            label="Status Rekrutmen"
            value={status}
            onChange={(val) => {
              const nextStatus = val as 'all' | 'open' | 'upcoming' | 'in_progress' | 'closed';
              setStatus(nextStatus);
              fetchList({ status: nextStatus, page: 1 });
            }}
            options={[
              { value: 'all', label: 'Semua Status' },
              { value: 'open', label: 'Sedang Dibuka' },
              { value: 'upcoming', label: 'Segera Dibuka' },
              { value: 'in_progress', label: 'Proses Seleksi' },
              { value: 'closed', label: 'Sudah Ditutup' },
            ]}
          />
          <FilterSelect
            id="rec-filter-sort"
            label="Urutkan"
            value={sort}
            onChange={(val) => {
              const nextSort = val as 'deadline_asc' | 'deadline_desc' | 'newest';
              setSort(nextSort);
              fetchList({ sort: nextSort, page: 1 });
            }}
            options={[
              { value: 'deadline_asc', label: 'Batas Pendaftaran Terdekat' },
              { value: 'deadline_desc', label: 'Batas Pendaftaran Terlama' },
              { value: 'newest', label: 'Terbaru Dipublikasikan' },
            ]}
          />
        </div>
      </div>

      {items.some((item) => item.period.is_demo) && (
        <div className="rounded-2xl border border-purple-200 bg-purple-50/80 px-4 py-3 flex items-start gap-3 text-xs text-purple-900">
          <Info className="size-4 text-purple-700 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>Contoh Rekrutmen (Simulasi / Demo):</strong> Peluang bertanda{' '}
            <span className="font-bold">SIMULASI</span> merupakan data demonstrasi untuk
            menampilkan alur rekrutmen platform dan bukan pengumuman resmi dari organisasi terkait.
          </p>
        </div>
      )}

      {!isPending && !error && (
        <div className="flex items-center justify-between text-xs text-neutral-500 px-1">
          <span>
            Menampilkan <strong className="text-neutral-800">{items.length}</strong> dari{' '}
            <strong className="text-neutral-800">{total}</strong> peluang rekrutmen
          </span>
        </div>
      )}

      {isPending ? (
        <LoadingState message="Memuat lowongan rekrutmen..." />
      ) : error ? (
        <ErrorState title="Gagal Memuat Rekrutmen" message={error} onRetry={() => fetchList({ page })} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Briefcase className="size-8 text-blue-600" />}
          title="Belum Ada Rekrutmen Ditemukan"
          description="Tidak ada peluang rekrutmen aktif yang cocok dengan filter Anda saat ini."
          onReset={search || category || division || status !== 'all' ? resetFilters : undefined}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {items.map((item) => (
              <RecruitmentCard key={item.period.id} item={item} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-4">
              <SecondaryButton
                size="sm"
                disabled={page <= 1}
                onClick={() => fetchList({ page: page - 1 })}
              >
                <ChevronLeft className="size-4" />
                Sebelumnya
              </SecondaryButton>
              <span className="text-xs font-semibold text-neutral-600">
                Halaman {page} dari {totalPages}
              </span>
              <SecondaryButton
                size="sm"
                disabled={page >= totalPages}
                onClick={() => fetchList({ page: page + 1 })}
              >
                Berikutnya
                <ChevronRight className="size-4" />
              </SecondaryButton>
            </div>
          )}
        </>
      )}
    </div>
  );
}

