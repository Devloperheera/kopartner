import React from 'react';
import { Users } from 'lucide-react';
import usePushNotifications from '../hooks/usePushNotifications';
import PushPageLayout from '../components/PushPageLayout';
import GroupsTab from '../components/GroupsTab';
import GroupModal from '../components/GroupModal';
import { useAdminAccess } from '../../access/AdminAccess';

const PushGroupsPage = () => {
  const { can } = useAdminAccess();
  const push = usePushNotifications('groups');

  return (
    <>
      <PushPageLayout
        icon={Users}
        title="Push Groups"
        subtitle="Saved audience segments for targeted campaigns"
        stats={null}
        showStats={false}
        statLabel="Groups"
        statValue={push.groups.length}
        error={push.error}
        success={push.success}
        onRefresh={push.refreshAll}
        primaryAction={can('push.manage') ? { label: 'New Group', onClick: push.openNewGroup } : null}
      >
        <GroupsTab
          groups={push.paginatedGroups}
          pagination={push.groupPagination}
          page={push.groupPage}
          pageSize={push.groupPageSize}
          onPageChange={push.handleGroupPageChange}
          onPageSizeChange={push.handleGroupPageSizeChange}
          onEdit={push.openEditGroup}
          onDelete={push.deleteGroup}
        />
      </PushPageLayout>

      <GroupModal
        open={push.groupModal}
        editingGroup={push.editingGroup}
        groupForm={push.groupForm}
        setGroupForm={push.setGroupForm}
        filterOptions={push.filterOptions}
        groupPreview={push.groupPreview}
        formLoading={push.formLoading}
        onClose={() => push.setGroupModal(false)}
        onPreview={push.handleGroupPreview}
        onSave={push.saveGroup}
      />
    </>
  );
};

export default PushGroupsPage;
