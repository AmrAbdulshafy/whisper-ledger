'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function NewSaleRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/sales?modal=new');
  }, [router]);

  return null;
}
