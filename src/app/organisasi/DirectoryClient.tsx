'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { getPublicOrganizations } from '@/lib/actions/organizations';
import { OrganizationCard } from '@/components/cards/OrganizationCard';
import { SearchInput } from '@/components/ui/SearchInput';
import { FilterSelect } from '@/components/ui/FilterSelect';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import {
  ORGANIZATION_CATEGORIES,
  ORGANIZATION_TYPES,
  type OrganizationRow,
} from '@/types/organization';
import { Building2, Plus, ChevronLeft, ChevronRight } from 'lucide-react';

interface DirectoryClientProps {
  initialOrganizations: OrganizationRow[];
  initialTotal: number;
  initialError?: string;
}

const PAGE_SIZE = 9;

export function DirectoryClient({
  initialOrganizations,
  initialTotal,
  initialError,
}: DirectoryClientProps) {
  const [organizations, setOrganizations] = useState<OrganizationRow[]>(initialOrganizations);
  const [total, setTotal] = useState<number>(initialTotal);
  const [error, setError] = useState<string | undefined>(initialError);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [organizationType, setOrganizationType] = useState('');
  const [verificationStatus, setVerificationStatus] = useState('verified');
  const [sort, setSort] = useState('name_asc');
  const [page, setPage] = useState(1);

  const [isPending, startTransition] = useTransition();

  const fetchOrganizations = (next: {
    search?: string;
    category?: string;
    organizationType?: string;
    verificationStatus?: string;
    sort?: string;
    page?: number;
  }) => {
    const query = {
      search: next.search ?? search,
      category: next.category ?? category,
      organizationType: next.organizationType ?? organizationType,
      verificationStatus: next.verificationStatus ?? verificationStatus,
      sort: next.sort ?? sort,
      page: next.page ?? 1,
      pageSize: PAGE_SIZE,
    };

    startTransition(async () => {
      const res = await getPublicOrganizations(query);
      setOrganizations(res.organizations);
      setTotal(res.total);
      setError(res.error);
      setPage(query.page);
    });
  };

  const resetFilters = () => {
    setSearch('');
    setCategory('');
    setOrganizationType('');
    setVerificationStatus('verified');
    setSort('name_asc');
    fetchOrganizations({
      search: '',
      category: '',
      organizationType: '',
      verificationStatus: 'verified',
      sort: 'name_asc',
      page: 1,
    });
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      {/* Search & Filter Toolbar */}
      <div className="bg-white rounded-3xl p-5 border border-neutral-200/90 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="flex-1">
            <SearchInput
              value={search}
              onChange={(val) => {
                setSearch(val);
                fetchOrganizations({ search: val, page: 1 });
              }}
              placeholder="Cari nama organisasi atau deskripsi..."
            />
          </div>
          <Link href="/organisasi/daftar" className="shrink-0">
            <PrimaryButton variant="brand" size="md" className="w-full md:w-auto justify-center">
              <Plus className="size-4" />
              Daftarkan Organisasi
            </PrimaryButton>
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <FilterSelect
            id="org-filter-category"
            label="Kategori"
            value={category}
            onChange={(val) => {
              setCategory(val);
              fetchOrganizations({ category: val, page: 1 });
            }}
            options={[
              { value: '', label: 'Semua Kategori' },
              ...ORGANIZATION_CATEGORIES.map((c) => ({ value: c, label: c })),
            ]}
          />
          <FilterSelect
            id="org-filter-type"
            label="Tipe Organisasi"
            value={organizationType}
            onChange={(val) => {
              setOrganizationType(val);
              fetchOrganizations({ organizationType: val, page: 1 });
            }}
            options={[
              { value: '', label: 'Semua Tipe' },
              ...ORGANIZATION_TYPES.map((t) => ({ value: t.value, label: t.label })),
            ]}
          />
          <FilterSelect
            id="org-filter-verification"
            label="Status Verifikasi"
            value={verificationStatus}
            onChange={(val) => {
              setVerificationStatus(val);
              fetchOrganizations({ verificationStatus: val, page: 1 });
            }}
            options={[{ value: 'verified', label: 'Terverifikasi Resmi' }]}
          />
          <FilterSelect
            id="org-filter-sort"
            label="Urutkan"
            value={sort}
            onChange={(val) => {
              setSort(val);
              fetchOrganizations({ sort: val, page: 1 });
            }}
            options={[
              { value: 'name_asc', label: 'Nama (A – Z)' },
              { value: 'name_desc', label: 'Nama (Z – A)' },
              { value: 'newest', label: 'Terbaru Diverifikasi' },
            ]}
          />
        </div>
      </div>

      {/* Results Count */}
      <div className="flex items-center justify-between text-xs text-neutral-500 px-1">
        <span>
          Menampilkan <strong className="text-neutral-900">{organizations.length}</strong> dari{' '}
          <strong className="text-neutral-900">{total}</strong> organisasi terverifikasi
        </span>
        {(search || category || organizationType) && (
          <button
            type="button"
            onClick={resetFilters}
            className="text-blue-600 font-semibold hover:underline cursor-pointer"
          >
            Reset filter
          </button>
        )}
      </div>

      {/* States */}
      {isPending ? (
        <LoadingState message="Memuat direktori organisasi..." />
      ) : error ? (
        <ErrorState
          title="Gagal Memuat Direktori"
          message={error}
          onRetry={() => fetchOrganizations({ page })}
        />
      ) : organizations.length === 0 ? (
        <EmptyState
          icon={<Building2 className="size-8 text-blue-600" />}
          title="Belum Ada Organisasi Ditemukan"
          description="Tidak ada organisasi terverifikasi yang cocok dengan pencarian Anda, atau belum ada organisasi yang dipublikasikan."
          onReset={search || category || organizationType ? resetFilters : undefined}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {organizations.map((org) => (
              <OrganizationCard key={org.id} organization={org} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-4">
              <SecondaryButton
                size="sm"
                disabled={page <= 1 || isPending}
                onClick={() => fetchOrganizations({ page: page - 1 })}
              >
                <ChevronLeft className="size-4" />
                Sebelumnya
              </SecondaryButton>
              <span className="text-xs font-semibold text-neutral-600">
                Halaman {page} dari {totalPages}
              </span>
              <SecondaryButton
                size="sm"
                disabled={page >= totalPages || isPending}
                onClick={() => fetchOrganizations({ page: page + 1 })}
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
