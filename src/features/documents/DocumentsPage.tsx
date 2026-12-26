import { useMemo, useRef, useState } from 'react'
import {
  Download,
  Eye,
  FilePen,
  FileText,
  History,
  Pencil,
  Plus,
  Settings2,
  Trash2,
  Upload,
} from 'lucide-react'
import {
  downloadDocument,
  getDocumentUrl,
  useUpdateDocument,
  useDeleteDocument,
  useAllEmployeeDocuments,
  useDeleteDocumentType,
  useDocumentTypes,
  useEmployeeDocuments,
  useSaveDocumentType,
  useUploadDocument,
  type DocumentType,
  type EmployeeDocument,
  type GeneratedFields,
} from './hooks'
import {
  useOnboarding,
  useOnboardingItems,
  useStartOnboarding,
  useUpdateItem,
  type OnboardingItem,
} from '@/features/onboarding/hooks'
import { useUsers } from '@/features/admin/users/hooks'
import { useTemplates } from '@/features/onboarding/hooks'
import { DocumentComposer, type ComposerStart } from './DocumentComposer'
import { DocumentFormatModal } from './DocumentFormatModal'
import { useToast } from '@/components/ui/toast-context'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card, CardBody } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import { Select } from '@/components/ui/Select'
import { Table, Tbody, Td, Th, Thead } from '@/components/ui/Table'
import { Pagination } from '@/components/ui/Pagination'
import { usePagination } from '@/lib/usePagination'
import { EmptyState } from '@/components/ui/EmptyState'
import { FileInput } from '@/components/ui/FileInput'
import { usePeople } from '@/lib/people'
import { formatDate, formatDateTime } from '@/lib/format'

const ITEM_STATUS: OnboardingItem['status'][] = ['pending', 'submitted', 'verified']

export function DocumentsPage() {
  const { data: users = [] } = useUsers()
  const [employeeId, setEmployeeId] = useState('')
  const effectiveUser =
    employeeId ||
    [...users].sort((a, b) => (a.full_name || a.email).localeCompare(b.full_name || b.email))[0]
      ?.id ||
    ''
  const { data: docs = [] } = useEmployeeDocuments(effectiveUser)
  const { data: documentTypes = [] } = useDocumentTypes()
  const upload = useUploadDocument()
  const del = useDeleteDocument()
  const toast = useToast()
  const [files, setFiles] = useState<File[]>([])
  const [pickedType, setPickedType] = useState('')
  const docType = pickedType || documentTypes[0]?.code || ''
  const setDocType = setPickedType
  const [title, setTitle] = useState('')
  const [editingDoc, setEditingDoc] = useState<EmployeeDocument | null>(null)
  const { data: people = [] } = usePeople()
  const typeName = (code: string) =>
    documentTypes.find((t) => t.code === code)?.name ??
    code.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
  const personName = (id: string | null) =>
    (id &&
      (people.find((p) => p.id === id)?.full_name || people.find((p) => p.id === id)?.email)) ||
    '—'
  const employee = users.find((u) => u.id === effectiveUser)
  const [deleting, setDeleting] = useState<EmployeeDocument | null>(null)
  const [historyType, setHistoryType] = useState<string | null>(null)
  const [manageTypes, setManageTypes] = useState(false)
  const [composer, setComposer] = useState<{ start?: ComposerStart } | null>(null)
  const [formatOpen, setFormatOpen] = useState(false)
  const { data: templates = [] } = useTemplates()
  const { data: allDocs = [], isLoading: allLoading } = useAllEmployeeDocuments()
  const [category, setCategory] = useState('')
  const [fileSearch, setFileSearch] = useState('')
  function chooseEmployee(id: string) {
    if (id === effectiveUser) return
    setEmployeeId(id)
    setCategory('')
    setFileSearch('')
    setTitle('')
    setFiles([])
    setPickedType('')
    setShowAllMissing(false)
  }
  const detailsRef = useRef<HTMLDivElement>(null)
  const sortedUsers = useMemo(
    () => [...users].sort((a, b) => (a.full_name || a.email).localeCompare(b.full_name || b.email)),
    [users],
  )
  const allLatest = useMemo(() => {
    const latest = new Map<string, EmployeeDocument>()
    for (const document of docs) {
      if (!latest.has(document.doc_type)) latest.set(document.doc_type, document)
    }
    return [...latest.values()]
  }, [docs])
  const categoryCounts = useMemo(
    () =>
      [...new Set(allLatest.map((d) => d.doc_type))].map((code) => ({
        code,
        name: typeName(code),
        count: allLatest.filter((d) => d.doc_type === code).length,
      })),
    // typeName only depends on documentTypes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allLatest, documentTypes],
  )
  const latestDocuments = allLatest.filter(
    (d) =>
      (!category || d.doc_type === category) &&
      [d.title, typeName(d.doc_type)]
        .join(' ')
        .toLowerCase()
        .includes(fileSearch.trim().toLowerCase()),
  )
  // Exit letters are only relevant when someone leaves, so they are not "missing".
  const missingTypes = documentTypes.filter(
    (t) =>
      t.is_active &&
      (t as { letter_stage?: string | null }).letter_stage !== 'exit' &&
      !allLatest.some((d) => d.doc_type === t.code),
  )
  const [showAllMissing, setShowAllMissing] = useState(false)
  const historyDocuments = docs.filter((document) => document.doc_type === historyType)
  const latestPage = usePagination(
    latestDocuments,
    25,
    `${effectiveUser}|${category}|${fileSearch}`,
  )
  const historyPage = usePagination(historyDocuments, 25, historyType)

  return (
    <div data-testid="documents-page">
      <PageHeader
        title="Doc Vault"
        description="Every employee's documents in one place: pick an employee, see what is on file and what is missing, upload new versions."
        actions={
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              data-testid="docvault-format"
              onClick={() => setFormatOpen(true)}
            >
              <FileText className="size-4" /> Company format
            </Button>
            <Button type="button" variant="outline" onClick={() => setManageTypes(true)}>
              <Settings2 className="size-4" /> Manage types
            </Button>
          </div>
        }
      />

      <VaultStats users={users} all={allDocs} />

      <div className="grid items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <EmployeeList
          users={users}
          all={allDocs}
          loading={allLoading}
          selectedId={effectiveUser}
          onSelect={(id) => {
            chooseEmployee(id)
            // On phones the list sits above the details: bring them into view.
            if (window.innerWidth < 1024)
              detailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }}
        />

        <div className="min-w-0 scroll-mt-4 space-y-4" ref={detailsRef}>
          <Card>
            <CardBody className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="bg-brand-100 text-brand-700 flex size-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold">
                    {initials(employee?.full_name || employee?.email || '?')}
                  </span>
                  <div className="min-w-0">
                    <h2
                      className="truncate text-base font-semibold text-slate-900"
                      data-testid="docs-heading"
                    >
                      {employee?.full_name || employee?.email || 'Employee'}
                    </h2>
                    <p className="truncate text-xs text-slate-500">
                      {employee?.employee_code ? `${employee.employee_code} · ` : ''}
                      {employee?.email}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2 text-center text-xs">
                  <div className="rounded-lg bg-slate-50 px-3 py-1.5">
                    <div className="text-base font-semibold text-slate-900">{allLatest.length}</div>
                    <div className="text-slate-500">documents</div>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-3 py-1.5">
                    <div className="text-base font-semibold text-slate-900">{docs.length}</div>
                    <div className="text-slate-500">files incl. versions</div>
                  </div>
                  <div className="rounded-lg bg-amber-50 px-3 py-1.5">
                    <div className="text-base font-semibold text-amber-700">
                      {missingTypes.length}
                    </div>
                    <div className="text-amber-700">types missing</div>
                  </div>
                </div>
              </div>

              {missingTypes.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5" data-testid="docs-missing">
                  <span className="text-xs text-slate-500">Not on file:</span>
                  {(showAllMissing ? missingTypes : missingTypes.slice(0, 8)).map((t) => (
                    <button
                      key={t.code}
                      type="button"
                      title={`Upload ${t.name}`}
                      onClick={() => setDocType(t.code)}
                      className="hover:border-brand-300 hover:text-brand-700 rounded-full border border-dashed border-slate-300 px-2 py-0.5 text-xs text-slate-500"
                    >
                      + {t.name}
                    </button>
                  ))}
                  {missingTypes.length > 8 && (
                    <button
                      type="button"
                      className="text-brand-700 text-xs font-medium hover:underline"
                      onClick={() => setShowAllMissing((v) => !v)}
                    >
                      {showAllMissing ? 'Show less' : `+${missingTypes.length - 8} more`}
                    </button>
                  )}
                </div>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardBody className="space-y-3">
              <h2 className="font-semibold text-slate-900">Add a document</h2>
              <form
                key={effectiveUser}
                className="grid items-end gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3 md:grid-cols-3"
                data-testid="doc-upload-form"
                onSubmit={(e) => {
                  e.preventDefault()
                  const file = files[0]
                  if (!file) {
                    toast.error('Choose a file first')
                    return
                  }
                  upload.mutate(
                    { employeeId: effectiveUser, docType, title: title.trim() || file.name, file },
                    {
                      onSuccess: () => {
                        toast.success('Document uploaded')
                        setCategory('')
                        setFileSearch('')
                        setTitle('')
                        setFiles([])
                      },
                      onError: (err) => toast.error('Upload failed', (err as Error).message),
                    },
                  )
                }}
              >
                <div>
                  <Label htmlFor="doc-emp">Employee</Label>
                  <Select
                    id="doc-emp"
                    data-testid="doc-employee-select"
                    value={effectiveUser}
                    onChange={(e) => {
                      chooseEmployee(e.target.value)
                    }}
                  >
                    {sortedUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name || u.email}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="doc-type">Category</Label>
                  <Select
                    id="doc-type"
                    data-testid="doc-type-select"
                    value={docType}
                    onChange={(e) => setDocType(e.target.value)}
                  >
                    {documentTypes.map((type) => (
                      <option key={type.id} value={type.code}>
                        {type.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="doc-title">Title</Label>
                  <Input
                    id="doc-title"
                    data-testid="doc-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Defaults to the file name"
                  />
                </div>
                <div className="md:col-span-2">
                  <Label htmlFor="doc-file">File</Label>
                  <FileInput id="doc-file" testid="doc-file" files={files} onChange={setFiles} />
                </div>
                <Button
                  type="submit"
                  data-testid="upload-document"
                  loading={upload.isPending}
                  className="w-full md:w-auto md:justify-self-start"
                >
                  <Upload className="size-4" /> Upload
                </Button>
              </form>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span>Or make a letter or document on the company format:</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  data-testid="create-document"
                  disabled={!employee}
                  onClick={() => setComposer({})}
                >
                  <FilePen className="size-4" /> Create document
                </Button>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold text-slate-900">
                  Files on record ({latestDocuments.length})
                </h2>
                <Input
                  type="search"
                  className="sm:w-64"
                  aria-label="Search documents"
                  placeholder="Search titles or categories"
                  value={fileSearch}
                  onChange={(e) => setFileSearch(e.target.value)}
                />
              </div>
              {allLatest.length > 0 && (
                <div className="flex flex-wrap gap-1.5" data-testid="docs-category-filter">
                  {[{ code: '', name: 'All', count: allLatest.length }, ...categoryCounts].map(
                    (c) => (
                      <button
                        key={c.code || 'all'}
                        type="button"
                        onClick={() => setCategory(c.code)}
                        className={
                          category === c.code
                            ? 'bg-brand-600 rounded-full px-3 py-1 text-xs font-medium text-white'
                            : 'rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200'
                        }
                      >
                        {c.name} <span className="opacity-70">{c.count}</span>
                      </button>
                    ),
                  )}
                </div>
              )}

              {docs.length === 0 ? (
                <EmptyState
                  title="No documents for this employee yet"
                  description="Use the form above to upload the first one."
                  testid="docs-empty"
                />
              ) : !latestDocuments.length ? (
                <div className="py-6 text-center text-sm">
                  No matching files.{' '}
                  <button
                    className="text-brand-700 underline"
                    onClick={() => {
                      setCategory('')
                      setFileSearch('')
                    }}
                  >
                    Clear filters
                  </button>
                </div>
              ) : (
                <Table data-testid="documents-table">
                  <Thead>
                    <tr>
                      <Th>Category</Th>
                      <Th>Title</Th>
                      <Th>Version</Th>
                      <Th>Uploaded</Th>
                      <Th className="text-right">Actions</Th>
                    </tr>
                  </Thead>
                  <Tbody>
                    {latestPage.pagedItems.map((d) => {
                      const versions = docs.filter(
                        (document) => document.doc_type === d.doc_type,
                      ).length
                      return (
                        <tr key={d.id} data-testid="document-row">
                          <Td>
                            <Badge tone="brand" data-testid="doc-category">
                              {typeName(d.doc_type)}
                            </Badge>
                          </Td>
                          <Td className="max-w-72">
                            <span className="flex items-center gap-2 font-medium text-slate-900">
                              <FileText className="size-4 shrink-0 text-slate-400" />
                              <span className="truncate" title={d.title}>
                                {d.title}
                              </span>
                            </span>
                          </Td>
                          <Td data-testid="doc-version" className="whitespace-nowrap">
                            v{d.version}
                            {versions > 1 && (
                              <span className="ml-1 text-xs text-slate-400">
                                ({versions} versions)
                              </span>
                            )}
                          </Td>
                          <Td className="text-xs whitespace-nowrap text-slate-500">
                            {formatDateTime(d.created_at)}
                            <div>by {personName(d.uploaded_by)}</div>
                          </Td>
                          <Td>
                            <div className="flex items-center justify-end gap-1">
                              <button
                                data-testid="download-document"
                                aria-label={`View ${d.title}`}
                                title="View"
                                className="text-brand-600 hover:bg-brand-50 rounded p-1.5"
                                onClick={async () => {
                                  const url = await getDocumentUrl(d.id, d.storage_path)
                                  if (url) window.open(url, '_blank')
                                  else toast.error('Could not open document')
                                }}
                              >
                                <Eye className="size-4" />
                              </button>
                              <button
                                data-testid="save-document"
                                aria-label={`Download ${d.title}`}
                                title="Download"
                                className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
                                onClick={async () => {
                                  const ok = await downloadDocument(d)
                                  if (!ok) toast.error('Could not download document')
                                }}
                              >
                                <Download className="size-4" />
                              </button>
                              {versions > 1 && (
                                <button
                                  aria-label={`Version history of ${d.title}`}
                                  title="Version history"
                                  className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
                                  onClick={() => setHistoryType(d.doc_type)}
                                >
                                  <History className="size-4" />
                                </button>
                              )}
                              {(d as GeneratedFields).content && (
                                <button
                                  data-testid="edit-document-content"
                                  aria-label={`Edit the text of ${d.title}`}
                                  title="Edit text (saves a new version)"
                                  className="hover:text-brand-600 rounded p-1 text-slate-400"
                                  onClick={() =>
                                    setComposer({
                                      start: {
                                        title: d.title,
                                        body: (d as GeneratedFields).content ?? '',
                                        docType: d.doc_type,
                                        refNo: (d as GeneratedFields).ref_no,
                                        templateId: (d as GeneratedFields).template_id,
                                        existing: true,
                                      },
                                    })
                                  }
                                >
                                  <FilePen className="size-4" />
                                </button>
                              )}
                              <button
                                data-testid="edit-document"
                                aria-label={`Edit ${d.title}`}
                                title="Edit"
                                className="hover:text-brand-600 rounded p-1 text-slate-400"
                                onClick={() => setEditingDoc(d)}
                              >
                                <Pencil className="size-4" />
                              </button>
                              <button
                                data-testid="delete-document"
                                aria-label={`Delete ${d.title}`}
                                title="Delete"
                                className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                onClick={() => setDeleting(d)}
                              >
                                <Trash2 className="size-4" />
                              </button>
                            </div>
                          </Td>
                        </tr>
                      )
                    })}
                  </Tbody>
                </Table>
              )}
              <Pagination {...latestPage} testid="latest-docs-pagination" />
            </CardBody>
          </Card>

          <JoiningChecklist employeeId={effectiveUser} />
        </div>
      </div>

      {formatOpen && <DocumentFormatModal onClose={() => setFormatOpen(false)} />}
      {composer && employee && (
        <DocumentComposer
          employee={employee}
          templates={templates}
          start={composer.start}
          seed={{
            full_name: employee.full_name ?? '',
            employee_code: employee.employee_code ?? '',
            email: employee.email ?? '',
            phone: employee.phone ?? '',
            date: formatDate(new Date().toISOString().slice(0, 10)),
          }}
          docTypes={documentTypes.filter((t) => t.is_active)}
          canAttach
          onClose={() => setComposer(null)}
        />
      )}

      {deleting && (
        <Modal
          open
          onClose={() => setDeleting(null)}
          title="Delete document"
          testid="doc-delete-modal"
        >
          <p className="text-sm text-slate-600">
            Permanently delete <strong>{deleting.title}</strong> (v{deleting.version}) and its file?
            This cannot be undone.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              data-testid="confirm-delete-document"
              loading={del.isPending}
              onClick={() =>
                del.mutate(
                  { id: deleting.id, storage_path: deleting.storage_path },
                  {
                    onSuccess: () => {
                      toast.success('Document deleted')
                      setDeleting(null)
                    },
                    onError: (e) => toast.error('Delete failed', (e as Error).message),
                  },
                )
              }
            >
              Delete
            </Button>
          </div>
        </Modal>
      )}
      {historyType && (
        <Modal
          open
          onClose={() => setHistoryType(null)}
          title="Version history"
          testid="document-version-history"
        >
          <div className="space-y-2">
            {historyPage.pagedItems.map((document) => (
              <div
                key={document.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm"
              >
                <span className="min-w-0">
                  <strong>v{document.version}</strong> · {document.title}
                  <span className="block text-xs text-slate-500">
                    {formatDateTime(document.created_at)} · by {personName(document.uploaded_by)}
                  </span>
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const url = await getDocumentUrl(document.id, document.storage_path)
                    if (url) window.open(url, '_blank')
                    else toast.error('Could not open document')
                  }}
                >
                  <Download className="size-4" /> Open
                </Button>
              </div>
            ))}
          </div>
          <Pagination {...historyPage} testid="doc-history-pagination" />
        </Modal>
      )}
      {manageTypes && <DocumentTypesModal onClose={() => setManageTypes(false)} />}
      {editingDoc && (
        <EditDocumentModal
          doc={editingDoc}
          types={documentTypes}
          onClose={() => setEditingDoc(null)}
        />
      )}
    </div>
  )
}

function EditDocumentModal({
  doc,
  types,
  onClose,
}: {
  doc: EmployeeDocument
  types: DocumentType[]
  onClose: () => void
}) {
  const update = useUpdateDocument()
  const toast = useToast()
  const [title, setTitle] = useState(doc.title)
  const [docType, setDocType] = useState(doc.doc_type)
  return (
    <Modal open onClose={onClose} title="Edit document" testid="edit-document-modal">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          update.mutate(
            { id: doc.id, title, docType },
            {
              onSuccess: () => {
                toast.success('Document updated')
                onClose()
              },
              onError: (err) => toast.error('Could not update', (err as Error).message),
            },
          )
        }}
      >
        <div>
          <Label htmlFor="edit-doc-title">Title</Label>
          <Input
            id="edit-doc-title"
            data-testid="edit-doc-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>
        <div>
          <Label htmlFor="edit-doc-type">Category</Label>
          <Select
            id="edit-doc-type"
            data-testid="edit-doc-type"
            value={docType}
            onChange={(e) => setDocType(e.target.value)}
          >
            {types.map((t) => (
              <option key={t.id} value={t.code}>
                {t.name}
              </option>
            ))}
            {!types.some((t) => t.code === doc.doc_type) && (
              <option value={doc.doc_type}>{doc.doc_type}</option>
            )}
          </Select>
        </div>
        <p className="text-xs text-slate-500">
          The file itself stays the same; upload again for a new version.
        </p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" data-testid="save-document-edit" loading={update.isPending}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function DocumentTypesModal({ onClose }: { onClose: () => void }) {
  const { data: types = [] } = useDocumentTypes(true)
  const save = useSaveDocumentType()
  const remove = useDeleteDocumentType()
  const toast = useToast()
  const [editing, setEditing] = useState<DocumentType | null>(null)
  const [name, setName] = useState('')

  function beginEdit(type?: DocumentType) {
    setEditing(type ?? null)
    setName(type?.name ?? '')
  }

  return (
    <Modal open onClose={onClose} title="Manage document types" testid="document-types-modal">
      <form
        className="mb-4 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          save.mutate(
            {
              id: editing?.id,
              name,
              code: editing?.code || name,
              isActive: editing?.is_active ?? true,
            },
            {
              onSuccess: () => {
                toast.success(editing ? 'Document type updated' : 'Document type created')
                beginEdit()
              },
              onError: (error) => toast.error('Save failed', (error as Error).message),
            },
          )
        }}
      >
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Document type name"
          required
        />
        <Button type="submit" loading={save.isPending}>
          <Plus className="size-4" /> {editing ? 'Save' : 'Add'}
        </Button>
      </form>
      <div className="max-h-80 space-y-2 overflow-auto">
        {types.map((type) => (
          <div
            key={type.id}
            className="flex items-center justify-between rounded-lg border border-slate-200 p-2 text-sm"
          >
            <span>
              {type.name} <span className="text-slate-400">({type.code})</span>
            </span>
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  save.mutate(
                    { id: type.id, name: type.name, code: type.code, isActive: !type.is_active },
                    { onError: (error) => toast.error('Update failed', (error as Error).message) },
                  )
                }
              >
                {type.is_active ? 'Active' : 'Inactive'}
              </Button>
              <button
                className="rounded p-1 text-slate-500"
                onClick={() => beginEdit(type)}
                aria-label={`Edit ${type.name}`}
              >
                <Pencil className="size-4" />
              </button>
              <button
                className="rounded p-1 text-red-500"
                onClick={() =>
                  remove.mutate(type.id, {
                    onError: (error) => toast.error('Delete failed', (error as Error).message),
                  })
                }
                aria-label={`Delete ${type.name}`}
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  )
}

/** New-joiner document checklist for the selected employee (moved from Communication). */
function JoiningChecklist({ employeeId }: { employeeId: string }) {
  const { data: onboarding } = useOnboarding(employeeId)
  const { data: items = [] } = useOnboardingItems(onboarding?.id ?? null)
  const start = useStartOnboarding()
  const updateItem = useUpdateItem()
  const toast = useToast()

  return (
    <Card data-testid="joining-checklist-card">
      <CardBody className="space-y-3">
        <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">
          Joining checklist
        </h2>
        {!onboarding ? (
          <Button
            data-testid="start-onboarding"
            loading={start.isPending}
            disabled={!employeeId}
            onClick={() =>
              start.mutate(employeeId, { onSuccess: () => toast.success('Onboarding started') })
            }
          >
            Start onboarding
          </Button>
        ) : (
          <ul className="space-y-2" data-testid="checklist">
            {items.map((it) => (
              <li
                key={it.id}
                data-testid="checklist-item"
                className="flex items-center justify-between gap-2 text-sm"
              >
                <span>{it.label}</span>
                <Select
                  data-testid={`item-status-${it.item_key}`}
                  value={it.status}
                  onChange={(e) =>
                    updateItem.mutate({
                      id: it.id,
                      status: e.target.value as OnboardingItem['status'],
                    })
                  }
                  className="h-8 w-32"
                >
                  {ITEM_STATUS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </Select>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}

function initials(name: string) {
  return (
    name
      .split(/[\s@.]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join('') || '?'
  )
}

type VaultUser = {
  id: string
  full_name: string
  email: string
  employee_code: string | null
  status?: string | null
}

/** Latest document per type for each employee (`all` is newest first). */
function latestByEmployee(all: EmployeeDocument[]) {
  const byEmployee = new Map<string, EmployeeDocument[]>()
  for (const doc of all) {
    const list = byEmployee.get(doc.employee_id) ?? []
    if (!list.some((d) => d.doc_type === doc.doc_type)) list.push(doc)
    byEmployee.set(doc.employee_id, list)
  }
  return byEmployee
}

/** Totals across the whole vault. */
function VaultStats({ users, all }: { users: VaultUser[]; all: EmployeeDocument[] }) {
  const byEmployee = latestByEmployee(all)
  const withDocs = users.filter((u) => (byEmployee.get(u.id)?.length ?? 0) > 0).length
  const stats = [
    { label: 'Employees', value: users.length },
    { label: 'With documents', value: withDocs },
    { label: 'Nothing uploaded', value: users.length - withDocs, warn: true },
    { label: 'Files on record', value: all.length },
  ]
  return (
    <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4" data-testid="vault-stats">
      {stats.map((s) => (
        <div key={s.label} className="rounded-xl border border-slate-200 bg-white px-4 py-3">
          <div
            className={`text-xl font-semibold ${s.warn && s.value ? 'text-amber-600' : 'text-slate-900'}`}
          >
            {s.value}
          </div>
          <div className="text-xs text-slate-500">{s.label}</div>
        </div>
      ))}
    </div>
  )
}

/**
 * Employee picker for the vault: search, filter by with / without documents,
 * and each person's count of documents on file.
 */
function EmployeeList({
  users,
  all,
  loading,
  selectedId,
  onSelect,
}: {
  users: VaultUser[]
  all: EmployeeDocument[]
  loading: boolean
  selectedId: string
  onSelect: (id: string) => void
}) {
  const [search, setSearch] = useState('')
  const [only, setOnly] = useState<'all' | 'with' | 'without'>('all')

  const rows = useMemo(() => {
    const byEmployee = latestByEmployee(all)
    const q = search.trim().toLowerCase()
    return users
      .map((u) => ({ user: u, docs: byEmployee.get(u.id) ?? [] }))
      .filter(({ user, docs }) => {
        if (only === 'with' && docs.length === 0) return false
        if (only === 'without' && docs.length > 0) return false
        if (!q) return true
        return [user.full_name, user.email, user.employee_code ?? '', ...docs.map((d) => d.title)]
          .join(' ')
          .toLowerCase()
          .includes(q)
      })
      .sort((a, b) =>
        (a.user.full_name || a.user.email).localeCompare(b.user.full_name || b.user.email),
      )
  }, [all, users, search, only])

  return (
    <Card className="lg:sticky lg:top-4">
      <CardBody className="space-y-3" data-testid="documents-by-employee">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Employees</h2>
          <p className="text-xs text-slate-500">Pick someone to see and manage their documents.</p>
        </div>
        <Input
          data-testid="docs-by-employee-search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, code or document"
        />
        <Select
          data-testid="docs-by-employee-filter"
          value={only}
          onChange={(e) => setOnly(e.target.value as 'all' | 'with' | 'without')}
        >
          <option value="all">All employees</option>
          <option value="with">With documents</option>
          <option value="without">Nothing uploaded</option>
        </Select>
        {loading ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : rows.length === 0 ? (
          <p
            className="py-4 text-center text-sm text-slate-500"
            data-testid="docs-by-employee-empty"
          >
            No employees match
          </p>
        ) : (
          <ul
            className="-mx-2 max-h-[60vh] space-y-0.5 overflow-y-auto"
            data-testid="docs-by-employee-table"
          >
            {rows.map(({ user, docs }) => {
              const active = user.id === selectedId
              return (
                <li key={user.id}>
                  <button
                    type="button"
                    data-testid="docs-by-employee-row"
                    onClick={() => onSelect(user.id)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left ${
                      active ? 'bg-brand-50 ring-brand-200 ring-1' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                        active ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {initials(user.full_name || user.email)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-900">
                        {user.full_name || user.email}
                        {user.status === 'inactive' && (
                          <span className="ml-1 text-xs font-normal text-slate-400">
                            (inactive)
                          </span>
                        )}
                      </span>
                      <span className="block truncate text-xs text-slate-500">
                        {user.employee_code || user.email}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                        docs.length
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-400'
                      }`}
                      title={`${docs.length} document${docs.length === 1 ? '' : 's'} on file`}
                    >
                      {docs.length}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}
