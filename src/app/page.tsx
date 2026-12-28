import { Workspace } from '@/components/Workspace';
import { isDatabaseConfigured } from '@/lib/server/briefStore';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  return <Workspace canSave={isDatabaseConfigured()} saved={null} />;
}
