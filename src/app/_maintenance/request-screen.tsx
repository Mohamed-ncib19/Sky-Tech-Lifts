import type { ReactNode } from "react";
import {
  addRequestNoteAction,
  approveReportAction,
  approveRequestAction,
  askClientAction,
  assignVisitAction,
  confirmAppointmentAction,
  followUpAction,
  rejectRequestAction,
  rescheduleVisitAction,
  returnReportAction,
  setRequestLeadAction,
} from "@/app/maintenance-actions";
import { priorityLabel } from "@/i18n/dictionaries";
import { getTranslator } from "@/i18n/server";
import { getMaintenanceRequest, listChiefs, listMaintenanceAssignees } from "@/modules/maintenance";
import { can, type AccessContext } from "@/server/policy/can";
import { ActionDialog } from "@/ui/action-dialog";
import { Banner, Button, HStack, MetadataList, MetadataListItem, Text, VStack } from "@/ui/ds";
import { ButtonForm } from "@/ui/fields";
import { FloorIndicator } from "@/ui/floor-indicator";
import { formatDate } from "@/ui/format";
import { Panel } from "@/ui/kpi";
import { FollowUpForm } from "@/ui/report-forms";
import { ReportBody } from "@/ui/report-view";
import { MessageRows, RequestView } from "@/ui/request-view";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { ReasonForm } from "@/ui/task-forms";
import { AppointmentForm, AssignVisitForm, ChiefForm, RescheduleForm } from "@/ui/visit-forms";
import { RecordRows } from "@/ui/work-lists";

const iso = (date: Date) => date.toISOString().slice(0, 10);

type Request = Awaited<ReturnType<typeof getMaintenanceRequest>>;

// One request (MRQ-03..13), for the administration (/admin/maintenance) and
// for the chief who leads it (/field/maintenance). Status and urgency sit in
// the header; the lifecycle under it; then the one next step this person can
// take, full width. Below, the request and the work on the left, what
// happened, the chief, internal notes and contracts on the right. The chief
// takes the steps of the work given to them; deciding on the request and
// choosing the chief stay with the administration.
export async function MaintenanceRequestScreen({ ctx, request, area }: { ctx: AccessContext; request: Request; area: "admin" | "field" }) {
  const { locale, t } = await getTranslator();
  const date = (value: Date | null) => formatDate(value, locale);
  const when = (value: Date, time: string | null) => (time ? t("ui.dateAtTime", { date: date(value), time }) : date(value));
  const admin = area === "admin";
  const decides = admin && can(ctx, "maintenance.request.review");
  const schedules = can(ctx, "maintenance.schedule") || request.youLead;
  const assigns = can(ctx, "maintenance.assign") || request.youLead;
  const validates = can(ctx, "maintenance.report.review") || request.youLead;
  // The chiefs of the request's kind, for whoever gives work to a chief.
  const chiefList = decides ? await listChiefs(ctx) : null;
  const chiefs = (chiefList?.[request.leadKind] ?? []).map((p) => ({ value: p.id, label: p.jobTitle ? `${p.fullName}, ${p.jobTitle}` : p.fullName }));
  const defaultChief = chiefList?.defaults[request.leadKind] ?? null;
  const toValidate = request.visits.find((entry) => entry.status === "pending_admin_validation");
  const reported = request.visits.filter((entry) => entry.reports.length > 0);
  const waitsForClient = request.status === "info_requested";
  const open = request.status === "pending_admin_review" || waitsForClient;
  const visit = request.visit;
  const notStarted = visit?.status === "scheduled" || visit?.status === "assigned";
  const people = assigns
    ? (await listMaintenanceAssignees(ctx)).map((p) => ({ value: p.id, label: p.jobTitle ? `${p.fullName}, ${p.jobTitle}` : p.fullName }))
    : [];
  const today = iso(new Date());
  const asked = when(request.preferredDate, request.preferredTime);

  const lifecycleStep =
    request.status === "closed" || visit?.status === "completed"
      ? 4
      : visit && ["in_progress", "pending_admin_validation", "correction_requested"].includes(visit.status)
        ? 3
        : visit
          ? 2
          : request.status === "approved"
            ? 1
            : 0;
  const lifecycleSteps = [
    { key: "submitted", label: t("stepper.request.submitted") },
    { key: "reviewed", label: t("stepper.request.reviewed") },
    { key: "scheduled", label: t("stepper.request.scheduled") },
    { key: "in_progress", label: t("stepper.request.inProgress") },
    { key: "closed", label: t("stepper.request.closed") },
  ];

  const assignDialog = visit ? (
    <ActionDialog
      label={visit.assigneeId ? t("maint.reassign") : t("maint.assign")}
      title={visit.assigneeId ? t("maint.reassignTitle") : t("maint.assign")}
      description={t("maint.assignDesc", { visit: visit.reference, when: when(visit.scheduledDate, visit.scheduledTime) })}
      variant={visit.assigneeId ? "secondary" : "primary"}
      size={visit.assigneeId ? "md" : "lg"}>
      <AssignVisitForm
        action={assignVisitAction.bind(null, request.id, visit.id)}
        people={people.filter((person) => person.value !== visit.assigneeId)}
        button={visit.assigneeId ? t("maint.reassignButton") : t("maint.assignButton")}
      />
    </ActionDialog>
  ) : null;

  const moveDialog = visit ? (
    <ActionDialog label={t("maint.move")} title={t("maint.move")} description={t("maint.moveDesc")} variant="secondary">
      <RescheduleForm action={rescheduleVisitAction.bind(null, request.id, visit.id)} today={today} date={iso(visit.scheduledDate)} time={visit.scheduledTime} />
    </ActionDialog>
  ) : null;

  // The one decision this page exists for, in workflow order. Only one shows.
  let next: { text: string; primary?: ReactNode; more?: ReactNode } | null = null;
  if (toValidate && validates) {
    next = {
      text: t("maint.next.validate", { visit: toValidate.reference }),
      primary: <ButtonForm action={approveReportAction.bind(null, request.id, toValidate.id)} label={t("maint.approveReport")} variant="primary" size="lg" />,
      more: (
        <>
          <ActionDialog label={t("maint.returnReport")} title={t("maint.returnReport")} description={t("maint.returnReportDesc")} variant="secondary">
            <ReasonForm
              action={returnReportAction.bind(null, request.id, toValidate.id, "reject")}
              label={t("maint.returnReason")}
              button={t("maint.returnButton")}
              variant="destructive"
            />
          </ActionDialog>
          <ActionDialog label={t("maint.askReport")} title={t("maint.askReport")} description={t("maint.askReportDesc")} variant="secondary">
            <ReasonForm
              action={returnReportAction.bind(null, request.id, toValidate.id, "request_info")}
              label={t("maint.question")}
              button={t("maint.sendQuestion")}
            />
          </ActionDialog>
          <ActionDialog label={t("maint.followUp")} title={t("maint.followUpTitle")} description={t("maint.followUpDesc")} variant="secondary">
            <FollowUpForm action={followUpAction.bind(null, request.id, toValidate.id)} today={today} />
          </ActionDialog>
        </>
      ),
    };
  } else if (open && decides) {
    next = {
      text: t("maint.next.review"),
      primary: (
        <ActionDialog
          label={t("maint.approve")}
          title={t("chief.approveTitle")}
          description={t(request.leadKind === "maintenance" ? "chief.approveDescMaintenance" : "chief.approveDescRepair")}
          variant="primary"
          size="lg">
          <ChiefForm
            action={approveRequestAction.bind(null, request.id)}
            chiefs={chiefs}
            defaultValue={defaultChief}
            button={t("maint.approve")}
            hint={t("chief.hint")}
          />
        </ActionDialog>
      ),
      more: (
        <>
          {waitsForClient ? null : (
            <ActionDialog label={t("maint.askClient")} title={t("maint.askClient")} description={t("maint.askClientDesc")} variant="secondary">
              <ReasonForm action={askClientAction.bind(null, request.id)} label={t("maint.askClientField")} button={t("maint.sendQuestion")} />
            </ActionDialog>
          )}
          <ActionDialog label={t("maint.reject")} title={t("maint.rejectTitle")} description={t("maint.rejectDesc")} variant="secondary">
            <ReasonForm action={rejectRequestAction.bind(null, request.id)} label={t("maint.rejectReason")} button={t("maint.rejectButton")} variant="destructive" />
          </ActionDialog>
        </>
      ),
    };
  } else if (request.status === "approved" && !visit) {
    next = {
      text: request.plannedByCompany ? t("chief.next.schedulePlanned", { when: asked }) : t("maint.next.schedule", { when: asked }),
      primary: schedules ? (
        <ActionDialog
          label={t("maint.setAppointment")}
          title={t("maint.setAppointment")}
          description={request.plannedByCompany ? t("chief.setAppointmentDescPlanned", { when: asked }) : t("maint.setAppointmentDesc", { when: asked })}
          variant="primary"
          size="lg">
          <AppointmentForm
            action={confirmAppointmentAction.bind(null, request.id)}
            people={people}
            today={today}
            preferredDate={iso(request.preferredDate)}
            preferredTime={request.preferredTime}
          />
        </ActionDialog>
      ) : null,
    };
  } else if (visit && !visit.assigneeId && notStarted) {
    next = { text: t("maint.next.assign"), primary: assigns ? assignDialog : null };
  }

  const visitPanel = visit ? (
    <Panel
      title={t("maint.visitTitle", { reference: visit.reference })}
      isRegion
      regionLabel={t("maint.visit")}
      actions={
        notStarted ? (
          <HStack gap={2} wrap="wrap">
            {assigns && visit.assigneeId ? assignDialog : null}
            {schedules ? moveDialog : null}
          </HStack>
        ) : null
      }>
      <MetadataList>
        <MetadataListItem label={t("col.appointment")}>{when(visit.scheduledDate, visit.scheduledTime)}</MetadataListItem>
        {request.plannedByCompany ? null : <MetadataListItem label={t("maint.clientAsked")}>{asked}</MetadataListItem>}
        <MetadataListItem label={t("maint.filter.person")}>{visit.assigneeName ?? t("ui.nobodyYet")}</MetadataListItem>
        <MetadataListItem label={t("maint.priority")}>{priorityLabel(visit.priority, locale)}</MetadataListItem>
        <MetadataListItem label={t("maint.instructions")}>{visit.instructions ?? t("common.none")}</MetadataListItem>
        <MetadataListItem label={t("maint.notes")}>{visit.internalNotes ?? t("common.none")}</MetadataListItem>
      </MetadataList>
      {request.assignments.length > 1 ? (
        <RecordRows
          label={t("maint.assignHistory")}
          rows={request.assignments.map((row) => ({
            id: row.id,
            title: `${row.visitReference}: ${row.assigneeName ?? t("maint.unknown")}`,
            detail: (
              <Text type="supporting" color="secondary">
                {[
                  t("maint.assignedBy", { name: row.assignedByName ?? t("ui.aColleague"), date: date(row.assignedAt) }),
                  row.endedAt ? t("maint.until", { date: date(row.endedAt) }) : t("ui.current"),
                ].join(", ")}
              </Text>
            ),
          }))}
        />
      ) : null}
      {request.schedule.length > 1 ? (
        <RecordRows
          label={t("maint.scheduleHistory")}
          rows={request.schedule.map((change) => ({
            id: change.id,
            title:
              change.type === "rescheduled" && change.previousDate
                ? t("maint.movedFromTo", { from: when(change.previousDate, change.previousTime), to: when(change.newDate, change.newTime) })
                : t("maint.confirmedFor", { date: when(change.newDate, change.newTime) }),
            detail: (
              <Text type="supporting" color="secondary">
                {[change.reason, change.actorName, date(change.at)].filter(Boolean).join(". ")}
              </Text>
            ),
          }))}
        />
      ) : null}
    </Panel>
  ) : null;

  const reports = reported.map((entry) => {
    const latest = entry.reports[entry.reports.length - 1];
    const earlier = entry.reports.slice(0, -1);
    return (
      <Panel key={entry.id} title={t("maint.reportOf", { visit: entry.reference })} isRegion>
        <HStack gap={2} vAlign="center" wrap="wrap">
          <StatusBadge status={`report.${latest.status}`} />
          <Text type="supporting" color="secondary">
            {[
              t("ui.version", { n: latest.versionNo }),
              latest.submittedByName ? t("maint.sentBy", { name: latest.submittedByName }) : null,
              date(latest.submittedAt),
              entry.followUpOf ? t("maint.followUpOf", { reference: entry.followUpOf }) : null,
            ]
              .filter(Boolean)
              .join(", ")}
          </Text>
        </HStack>
        <ReportBody label={t("maint.reportOf", { visit: entry.reference })} report={latest} />
        {latest.review ? (
          <Text type="supporting" color="secondary">
            {[
              t("maint.decidedBy", { name: latest.review.reviewerName ?? t("ui.aColleague"), date: date(latest.review.at) }),
              latest.review.reason,
              latest.review.followUpReference ? t("maint.followUpVisit", { reference: latest.review.followUpReference }) : null,
            ]
              .filter(Boolean)
              .join(". ")}
          </Text>
        ) : null}
        {earlier.length > 0 ? (
          <RecordRows
            label={t("maint.earlierVersions", { reference: entry.reference })}
            rows={earlier.map((version) => ({
              id: version.id,
              title: t("ui.version", { n: version.versionNo }),
              detail: (
                <VStack gap={2}>
                  <HStack gap={2} vAlign="center" wrap="wrap">
                    <StatusBadge status={`report.${version.status}`} />
                    <Text type="supporting" color="secondary">
                      {date(version.submittedAt)}
                    </Text>
                  </HStack>
                  <Text>{version.workPerformed}</Text>
                  {version.review?.reason ? (
                    <Text type="supporting" color="secondary">
                      {version.review.reviewerName ?? t("ui.aColleague")}: {version.review.reason}
                    </Text>
                  ) : null}
                </VStack>
              ),
              end: (
                <ActionDialog
                  label={t("maint.openVersion", { n: version.versionNo })}
                  title={t("maint.versionOf", { reference: entry.reference, n: version.versionNo })}
                  variant="ghost">
                  <ReportBody label={t("maint.versionOf", { reference: entry.reference, n: version.versionNo })} report={version} />
                </ActionDialog>
              ),
            }))}
          />
        ) : null}
      </Panel>
    );
  });

  const notes = decides ? (
    <Panel
      title={t("maint.notes")}
      isRegion
      actions={
        <ActionDialog label={t("maint.addNote")} title={t("maint.addNoteTitle")} description={t("maint.addNoteDesc")} variant="secondary" icon="add">
          <ReasonForm action={addRequestNoteAction.bind(null, request.id)} label={t("maint.note")} button={t("maint.saveNote")} />
        </ActionDialog>
      }>
      {request.internalNotes.length === 0 ? (
        <Text color="secondary">{t("maint.notesEmpty")}</Text>
      ) : (
        <MessageRows label={t("maint.notes")} messages={request.internalNotes} />
      )}
    </Panel>
  ) : null;

  // Who leads the work; the administration can give it to another chief.
  const chiefPanel =
    request.status === "approved" || request.lead ? (
      <Panel
        title={t(request.leadKind === "maintenance" ? "chief.titleMaintenance" : "chief.titleRepair")}
        isRegion
        actions={
          decides && request.status === "approved" ? (
            <ActionDialog
              label={request.lead ? t("chief.change") : t("chief.give")}
              title={request.lead ? t("chief.change") : t("chief.give")}
              description={t("chief.giveDesc")}
              variant="secondary">
              <ChiefForm
                action={setRequestLeadAction.bind(null, request.id)}
                chiefs={chiefs}
                defaultValue={request.lead?.id ?? null}
                button={t("chief.save")}
                hint={t("chief.hint")}
              />
            </ActionDialog>
          ) : null
        }>
        <Text>{request.lead ? request.lead.name : t("chief.nobody")}</Text>
        <Text type="supporting" color="secondary">
          {request.youLead ? t("chief.youLead") : request.lead ? t("chief.leadDoes") : t("chief.adminDoes")}
        </Text>
      </Panel>
    ) : null;

  const contracts =
    request.contracts.length > 0 ? (
      <Panel title={t("maint.contracts")} isRegion regionLabel={t("maint.contractsLabel")}>
        <RecordRows
          label={t("maint.contractsLabel")}
          rows={request.contracts.map((contract) => ({
            id: contract.id,
            href: admin ? `/admin/contracts/${contract.id}` : undefined,
            title: contract.reference,
            detail: (
              <HStack gap={2} vAlign="center" wrap="wrap">
                <StatusBadge status={`contract.${contract.state}`} />
                <Text type="supporting" color="secondary">
                  {t("ui.dateRange", { from: date(contract.startDate), to: contract.endDate ? date(contract.endDate) : t("maint.noEnd") })}
                </Text>
              </HStack>
            ),
          }))}
        />
      </Panel>
    ) : null;

  return (
    <Page
      title={request.reference}
      crumbs={[admin ? { label: t("pages.maintenance.title"), href: "/admin/maintenance" } : { label: t("chief.myWork"), href: "/field/maintenance" }]}
      actions={admin ? <Button label={t("maint.elevatorHistory")} href={`/admin/elevators/${request.elevatorId}`} variant="secondary" /> : null}
      meta={
        <>
          <StatusBadge status={visit ? `visit.${visit.status}` : `request.${request.status}`} />
          <StatusBadge status={`urgency.${request.urgency}`} />
          <Text color="secondary">{[request.customerName, request.buildingName, request.elevatorReference].join(" · ")}</Text>
        </>
      }>
      {request.status !== "rejected" && request.status !== "cancelled" ? (
        <FloorIndicator label={t("stepper.request.label")} steps={lifecycleSteps} activeStep={lifecycleStep} />
      ) : null}
      <RequestView
        request={{ ...request, appointment: visit ? { date: visit.scheduledDate, time: visit.scheduledTime } : null }}
        showCustomer
        main={
          visitPanel || reports.length > 0 ? (
            <>
              {visitPanel}
              {reports}
            </>
          ) : null
        }
        aside={
          chiefPanel || notes || contracts ? (
            <>
              {chiefPanel}
              {notes}
              {contracts}
            </>
          ) : null
        }>
        {waitsForClient ? <Banner status="warning" title={t("maint.waitingTitle")} description={t("maint.waitingDesc")} /> : null}
        {request.status === "rejected" ? <Banner status="error" title={t("maint.rejectedTitle")} description={request.rejectionReason ?? undefined} /> : null}
        {request.status === "closed" ? <Banner status="success" title={t("maint.closedTitle")} description={t("maint.closedDesc")} /> : null}
        {next ? (
          <Panel title={t("common.nextStep")} isRegion>
            <Text color="secondary">{next.text}</Text>
            {next.primary || next.more ? (
              <HStack gap={2} wrap="wrap" vAlign="center">
                {next.primary}
                {next.more}
              </HStack>
            ) : null}
          </Panel>
        ) : null}
      </RequestView>
    </Page>
  );
}
