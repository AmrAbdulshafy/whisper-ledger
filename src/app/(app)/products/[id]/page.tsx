'use client';

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';

export default function ProductDetailsRedirect() {
  const router = useRouter();
  const params = useParams<{ id: string }>();

  useEffect(() => {
    if (params?.id) {
      router.replace(`/products?view=${params.id}`);
    } else {
      router.replace('/products');
    }
  }, [params, router]);

  return null;
}
