import React from 'react';
import { Bell } from 'lucide-react';
import usePushNotifications from '../hooks/usePushNotifications';
import PushPageLayout from '../components/PushPageLayout';
import CampaignsTab from '../components/CampaignsTab';
import CampaignModal from '../components/CampaignModal';
import HistoryModal from '../components/HistoryModal';
import { useAdminAccess } from '../../access/AdminAccess';

const PushCampaignsPage = () => {
  const { can } = useAdminAccess();
  const push = usePushNotifications('campaigns');

  return (
    <>
      <PushPageLayout
        icon={Bell}
        title="Push Campaigns"
        subtitle="Create, send and track FCM notification campaigns"
        stats={push.stats}
        statLabel="Campaigns"
        statValue={push.stats?.total_campaigns ?? 0}
        error={push.error}
        success={push.success}
        onRefresh={push.refreshAll}
        primaryAction={can('push.manage') ? { label: 'New Campaign', onClick: push.openCreate } : null}
      >
        <CampaignsTab
          loading={push.loading}
          campaigns={push.campaigns}
          pagination={push.campaignPagination}
          page={push.campaignPage}
          pageSize={push.campaignPageSize}
          onPageChange={push.handleCampaignPageChange}
          onPageSizeChange={push.handleCampaignPageSizeChange}
          onEdit={push.openEdit}
          onSend={push.handleSend}
          onDelete={push.handleDelete}
          onHistory={push.openHistory}
        />
      </PushPageLayout>

      <CampaignModal
        open={push.modalOpen}
        editing={push.editing}
        form={push.form}
        setForm={push.setForm}
        groups={push.groups}
        filterOptions={push.filterOptions}
        preview={push.preview}
        formLoading={push.formLoading}
        onClose={() => push.setModalOpen(false)}
        onPreview={push.handlePreview}
        onSave={push.handleSave}
      />

      <HistoryModal
        open={push.historyOpen}
        campaign={push.historyCampaign}
        rows={push.historyRows}
        onClose={() => push.setHistoryOpen(false)}
      />
    </>
  );
};

export default PushCampaignsPage;
