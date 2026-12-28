import React from 'react';
import { Smartphone } from 'lucide-react';
import usePushNotifications from '../hooks/usePushNotifications';
import PushPageLayout from '../components/PushPageLayout';
import AudienceTab from '../components/AudienceTab';

const PushAudiencePage = () => {
  const push = usePushNotifications('audience');

  return (
    <PushPageLayout
      icon={Smartphone}
      title="FCM Audience"
      subtitle="Browse users with FCM tokens and filter push targets"
      stats={push.stats}
      statLabel="FCM Users"
      statValue={push.stats?.users_with_fcm ?? '—'}
      error={push.error}
      success={push.success}
      onRefresh={push.refreshAll}
    >
      <AudienceTab
        audienceFilters={push.audienceFilters}
        setAudienceFilters={push.setAudienceFilters}
        audienceSummary={push.audienceSummary}
        audience={push.audience}
        audiencePagination={push.audiencePagination}
        onApply={push.fetchAudience}
        onPageChange={push.handleAudiencePageChange}
        onPageSizeChange={push.handleAudiencePageSizeChange}
      />
    </PushPageLayout>
  );
};

export default PushAudiencePage;
