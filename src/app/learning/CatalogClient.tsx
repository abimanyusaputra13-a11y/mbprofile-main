'use client';

import React, { useState, useTransition } from 'react';
import { getPublicLearningCourses } from '@/lib/actions/learning';
import { LearningCourseCard } from '@/components/cards/LearningCourseCard';
import { SearchInput } from '@/components/ui/SearchInput';
import { FilterSelect } from '@/components/ui/FilterSelect';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import type { LearningCategoryRow, PublicCourseCardItem } from '@/types/learning';
import { BookOpen, ChevronLeft, ChevronRight } from 'lucide-react';

interface CatalogClientProps {
  initialItems: PublicCourseCardItem[];
  initialTotal: number;
  categories: LearningCategoryRow[];
  initialError?: string;
}

const PAGE_SIZE = 9;

export function CatalogClient({
  initialItems,
  initialTotal,
  categories,
  initialError,
}: CatalogClientProps) {
  const [items, setItems] = useState<PublicCourseCardItem[]>(initialItems);
  const [total, setTotal] = useState(initialTotal);
  const [error, setError] = useState<string | undefined>(initialError);

  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [sort, setSort] = useState<'newest' | 'popular'>('newest');
  const [page, setPage] = useState(1);

  const [isPending, startTransition] = useTransition();

  const fetchCatalog = (next: {
    search?: string;
    categoryId?: string;
    difficulty?: string;
    sort?: 'newest' | 'popular';
    page?: number;
  }) => {
    const query = {
      search: next.search ?? search,
      categoryId: next.categoryId ?? categoryId,
      difficulty: next.difficulty ?? difficulty,
      sort: next.sort ?? sort,
      page: next.page ?? 1,
      pageSize: PAGE_SIZE,
    };

    startTransition(async () => {
      const res = await getPublicLearningCourses(query);
      setItems(res.items);
      setTotal(res.total);
      setError(res.error);
      setPage(query.page);
    });
  };

  const resetFilters = () => {
    setSearch('');
    setCategoryId('');
    setDifficulty('');
    setSort('newest');
    fetchCatalog({ search: '', categoryId: '', difficulty: '', sort: 'newest', page: 1 });
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-5 border border-neutral-200/90 shadow-xs space-y-4">
        <SearchInput
          value={search}
          onChange={(val) => {
            setSearch(val);
            fetchCatalog({ search: val, page: 1 });
          }}
          placeholder="Cari judul kursus, topik, atau nama organisasi..."
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <FilterSelect
            id="learn-filter-category"
            label="Kategori"
            value={categoryId}
            onChange={(val) => {
              setCategoryId(val);
              fetchCatalog({ categoryId: val, page: 1 });
            }}
            options={[
              { value: '', label: 'Semua Kategori' },
              ...categories.map((c) => ({ value: c.id, label: c.name })),
            ]}
          />
          <FilterSelect
            id="learn-filter-difficulty"
            label="Tingkat Kesulitan"
            value={difficulty}
            onChange={(val) => {
              setDifficulty(val);
              fetchCatalog({ difficulty: val, page: 1 });
            }}
            options={[
              { value: '', label: 'Semua Tingkat' },
              { value: 'beginner', label: 'Pemula' },
              { value: 'intermediate', label: 'Menengah' },
              { value: 'advanced', label: 'Lanjutan' },
            ]}
          />
          <FilterSelect
            id="learn-filter-sort"
            label="Urutkan"
            value={sort}
            onChange={(val) => {
              const s = val as 'newest' | 'popular';
              setSort(s);
              fetchCatalog({ sort: s, page: 1 });
            }}
            options={[
              { value: 'newest', label: 'Terbaru' },
              { value: 'popular', label: 'Paling Banyak Diikuti' },
            ]}
          />
        </div>
      </div>

      {isPending ? (
        <LoadingState message="Memuat katalog kursus..." />
      ) : error ? (
        <ErrorState title="Gagal Memuat Katalog" message={error} onRetry={() => fetchCatalog({ page })} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="size-8 text-blue-600" />}
          title="Belum Ada Kursus Ditemukan"
          description="Belum ada kursus gratis yang sesuai dengan filter Anda saat ini."
          onReset={search || categoryId || difficulty ? resetFilters : undefined}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {items.map((item) => (
              <LearningCourseCard key={item.course.id} item={item} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-4">
              <SecondaryButton
                size="sm"
                disabled={page <= 1}
                onClick={() => fetchCatalog({ page: page - 1 })}
              >
                <ChevronLeft className="size-4" /> Sebelumnya
              </SecondaryButton>
              <span className="text-xs font-semibold text-neutral-600">
                Halaman {page} dari {totalPages}
              </span>
              <SecondaryButton
                size="sm"
                disabled={page >= totalPages}
                onClick={() => fetchCatalog({ page: page + 1 })}
              >
                Berikutnya <ChevronRight className="size-4" />
              </SecondaryButton>
            </div>
          )}
        </>
      )}
    </div>
  );
}

