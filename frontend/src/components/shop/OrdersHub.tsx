'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PackagePlus, ShoppingBag } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/components/providers/AuthProvider';
import { OrdersView } from './OrdersView';
import { MyProductRequests } from './MyProductRequests';

type TabKey = 'orders' | 'requests';

export function OrdersHub() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialTab: TabKey = searchParams.get('tab') === 'requests' ? 'requests' : 'orders';
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [orderCount, setOrderCount] = useState<number>(0);
  const [requestCount, setRequestCount] = useState<number>(0);

  // Sinkronkan state jika URL ?tab= berubah
  useEffect(() => {
    const t = searchParams.get('tab');
    setActiveTab(t === 'requests' ? 'requests' : 'orders');
  }, [searchParams]);

  // Ambil jumlah data untuk badge di tab
  useEffect(() => {
    if (!user) {
      setOrderCount(0);
      setRequestCount(0);
      return;
    }

    const userId = user.id;
    const supabase = createClient();

    Promise.all([
      supabase.from('orders').select('id', { count: 'exact', head: true }).eq('user_id', userId),
      supabase.from('product_requests').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    ]).then(([ordRes, reqRes]) => {
      setOrderCount(ordRes.count ?? 0);
      setRequestCount(reqRes.count ?? 0);
    });
  }, [user]);

  function switchTab(next: TabKey) {
    setActiveTab(next);
    const params = new URLSearchParams(searchParams.toString());
    if (next === 'orders') {
      params.delete('tab');
    } else {
      params.set('tab', 'requests');
    }
    const qs = params.toString();
    router.replace(qs ? `/orders?${qs}` : '/orders', { scroll: false });
  }

  return (
    <div className="space-y-6">
      {/* Segmented Navigation 2 Menu */}
      <div className="card grid grid-cols-2 gap-1.5 p-1.5">
        <button
          type="button"
          onClick={() => switchTab('orders')}
          className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition sm:text-sm ${
            activeTab === 'orders'
              ? 'bg-warung-green text-white shadow-sm'
              : 'text-warung-gray hover:bg-warung-paper-dim hover:text-warung-ink'
          }`}
        >
          <ShoppingBag className="size-4 shrink-0" />
          <span className="truncate">Pesanan Saya</span>
          {user && orderCount > 0 && (
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                activeTab === 'orders'
                  ? 'bg-white/20 text-white'
                  : 'bg-warung-paper-dim text-warung-ink'
              }`}
            >
              {orderCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => switchTab('requests')}
          className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition sm:text-sm ${
            activeTab === 'requests'
              ? 'bg-warung-green text-white shadow-sm'
              : 'text-warung-gray hover:bg-warung-paper-dim hover:text-warung-ink'
          }`}
        >
          <PackagePlus className="size-4 shrink-0" />
          <span className="truncate">Request Barang</span>
          {user && requestCount > 0 && (
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                activeTab === 'requests'
                  ? 'bg-white/20 text-white'
                  : 'bg-warung-paper-dim text-warung-ink'
              }`}
            >
              {requestCount}
            </span>
          )}
        </button>
      </div>

      {/* Konten Tab Aktif */}
      <div>
        {activeTab === 'orders' ? (
          <OrdersView />
        ) : (
          <MyProductRequests onCountChange={setRequestCount} />
        )}
      </div>
    </div>
  );
}