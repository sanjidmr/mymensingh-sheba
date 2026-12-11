import DirectoryShell from '@/components/directory/DirectoryShell';
import VehicleCategoryCards from '@/components/vehicle-booking/VehicleCategoryCards';

export default function VehicleDirectory() {
  return (
    <DirectoryShell
      title="গাড়ি, অটো ও CNG ভাড়া"
      subtitle="যানবাহনের তালিকা দেখুন এবং চালক বা মালিকের সঙ্গে সরাসরি যোগাযোগ করুন।"
      breadcrumbs={[{ label: 'গাড়ি, অটো ও CNG ভাড়া' }]}
    >
      <VehicleCategoryCards className="mt-5" />
    </DirectoryShell>
  );
}