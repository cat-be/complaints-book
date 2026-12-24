export type SubmissionType = 'complaint' | 'suggestion';

export type NotifyMode = 'all' | 'official' | 'off';

export type SubmissionStatus =
    | 'new'
    | 'reviewing'
    | 'needs_clarification'
    | 'transferred'
    | 'in_progress'
    | 'approved'
    | 'resolved'
    | 'rejected'
    | 'archived';

export type CategoryItem = {
    id: number;
    name: string;
    slug: string;
    description?: string | null;
    sort_order?: number;
    is_active?: boolean;
    submissions_count?: number;
};

export type SubmissionItem = {
    id: number;
    type: SubmissionType;
    type_label: string;
    status: SubmissionStatus;
    status_label: string;
    title: string;
    content: string;
    pros: string | null;
    cons: string | null;
    is_anonymous: boolean;
    author_display: string;
    category: {
        id: number;
        name: string;
        slug: string;
    } | null;
    discussion_open: boolean;
    positive_count: number;
    negative_count: number;
    user_reaction: -1 | 1 | null;
    notify_mode?: NotifyMode;
    comments_count: number;
    created_at_formatted: string;
    created_at_iso: string | null;
};

export type EvidenceFileItem = {
    index: number;
    name: string;
    mime_type: string;
    size: number;
    url: string;
};

export type StatusHistoryItem = {
    id: number;
    old_status_label: string | null;
    new_status_label: string;
    reason: string | null;
    changed_by: string | null;
    created_at_formatted: string;
};

export type CommentItem = {
    id: number;
    parent_id: number | null;
    content: string;
    is_deleted: boolean;
    deletion_reason: string | null;
    is_official: boolean;
    author_display: string | null;
    can_edit: boolean;
    can_delete: boolean;
    edited_at_formatted: string | null;
    created_at_formatted: string;
};

export type SubmissionDetailData = {
    id: number;
    type: SubmissionType;
    type_label: string;
    status: SubmissionStatus;
    status_label: string;
    title: string;
    content: string;
    pros: string | null;
    cons: string | null;
    is_anonymous: boolean;
    author_display: string;
    category: {
        id: number;
        name: string;
        slug: string;
    } | null;
    discussion_open: boolean;
    positive_count: number;
    negative_count: number;
    user_reaction: -1 | 1 | null;
    notify_mode?: NotifyMode;
    created_at_formatted: string;
    can_view_evidence: boolean;
    evidence: string | null;
    evidence_files: EvidenceFileItem[];
    has_evidence: boolean;
    status_history: StatusHistoryItem[];
    comments: CommentItem[];
};

export type StatusOption = {
    value: SubmissionStatus;
    label: string;
};

export type SubmissionFilters = {
    type: 'all' | SubmissionType;
    status: 'all' | SubmissionStatus;
    category: string;
    search: string;
};

export type ReportTarget = {
    type: 'submission' | 'comment';
    id: number;
};

export type NotificationType =
    | 'comment'
    | 'comment_reply'
    | 'report_new'
    | 'report_reply';

export type NotificationItem = {
    id: number;
    type?: NotificationType;
    submission_id: number | null;
    report_id?: number | null;
    submission_title: string;
    actor_name: string;
    is_official: boolean;
    message?: string | null;
    is_read: boolean;
    created_at_formatted: string;
};

export type UserComplaintItem = {
    id: number;
    status: SubmissionStatus;
    status_label: string;
    title: string;
    content: string;
    category_name: string;
    is_anonymous: boolean;
    comments_count: number;
    latest_official_reply: string | null;
    created_at_formatted: string;
};

export type UserReportItem = {
    id: number;
    reportable_type: 'submission' | 'comment';
    reportable_id: number;
    submission_id: number | null;
    target_preview: string;
    reason: string;
    status: 'open' | 'reviewed' | 'dismissed';
    reviewer_nickname: string | null;
    admin_reply: string | null;
    replied_by_nickname: string | null;
    replied_at_formatted: string | null;
    created_at_formatted: string;
};

export type NotificationsState = {
    unread_count: number;
    items: NotificationItem[];
};
