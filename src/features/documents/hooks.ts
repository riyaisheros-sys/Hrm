import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { safeFileName } from '@/lib/storageKey'
import { useAuth } from '@/features/auth/auth-context'
import type { Tables } from '@/types/database.types'

export type EmployeeDocument = Tables<'employee_documents'>
export type DocumentType = Tables<'document_types'>

export function useDocumentTypes(includeInactive = false) {
  return useQuery({
    queryKey: ['document-types', includeInactive],
    queryFn: async () => {
      let query = supabase.from('document_types').select('*').order('name')
      if (!includeInactive) query = query.eq('is_active', true)
      const { data, error } = await query
      if (error) throw error
      return data
    },
  })
}

export function useSaveDocumentType() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { id?: string; name: string; code: string; isActive: boolean }) => {
      const values = {
        name: input.name.trim(),
        code: input.code
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_|_$/g, ''),
        is_active: input.isActive,
      }
      // The code is what documents and templates store, so it is fixed once
      // created: renaming a type keeps every existing record linked to it.
      const { data, error } = input.id
        ? await supabase
            .from('document_types')
            .update({ name: values.name, is_active: values.is_active })
            .eq('id', input.id)
            .select('id')
        : await supabase.from('document_types').insert(values).select('id')
      if (error) {
        if (error.code === '23505') throw new Error('A document type with this code already exists')
        throw error
      }
      if (!data?.length) throw new Error('Not allowed to change document types')
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['document-types'] })
      qc.invalidateQueries({ queryKey: ['central-master', 'document_types'] })
    },
  })
}

export function useDeleteDocumentType() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from('document_types')
        .delete()
        .eq('id', id)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to delete document types')
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['document-types'] })
      qc.invalidateQueries({ queryKey: ['central-master', 'document_types'] })
    },
  })
}

export function useEmployeeDocuments(employeeId: string | null) {
  return useQuery({
    queryKey: ['emp-documents', employeeId],
    enabled: !!employeeId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('employee_documents')
        .select('*')
        .eq('employee_id', employeeId!)
        .order('doc_type')
        .order('version', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

/** Every uploaded document across all employees (admin overview). RLS limits
 *  this to what the caller may see. */
export function useAllEmployeeDocuments() {
  return useQuery({
    queryKey: ['emp-documents', 'all'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('employee_documents')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useMyDocuments() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['my-documents', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('employee_documents')
        .select('*')
        .eq('employee_id', user!.id)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useUploadDocument() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: async (input: {
      employeeId: string
      docType: string
      title: string
      file: File
    }) => {
      const path = `${input.employeeId}/${input.docType}/${crypto.randomUUID()}-${safeFileName(input.file.name)}`
      const up = await supabase.storage
        .from('documents')
        .upload(path, input.file, { upsert: false })
      if (up.error) throw up.error
      const { error } = await supabase.from('employee_documents').insert({
        employee_id: input.employeeId,
        doc_type: input.docType,
        title: input.title,
        storage_path: path,
        uploaded_by: user?.id ?? null,
      })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['emp-documents'] }),
  })
}

/** Remove a document: DB row + stored file. Requires documents.manage. */
export function useDeleteDocument() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (doc: { id: string; storage_path: string }) => {
      const { error } = await supabase.from('employee_documents').delete().eq('id', doc.id)
      if (error) throw error
      // Best-effort file cleanup; the row is the source of truth.
      await supabase.storage.from('documents').remove([doc.storage_path])
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['emp-documents'] }),
  })
}

/** Rename a document or move it to another category (documents edit right). */
export function useUpdateDocument() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { id: string; title: string; docType: string }) => {
      if (!input.title.trim()) throw new Error('Title is required')
      const { data, error } = await supabase
        .from('employee_documents')
        .update({ title: input.title.trim(), doc_type: input.docType })
        .eq('id', input.id)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to edit this document')
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['emp-documents'] }),
  })
}

/** Save a document to the computer under its title (logged like Open). */
export async function downloadDocument(doc: { id: string; storage_path: string; title: string }) {
  const url = await getDocumentUrl(doc.id, doc.storage_path)
  if (!url) return false
  const blob = await fetch(url).then((r) => (r.ok ? r.blob() : null))
  if (!blob) return false
  const ext = doc.storage_path.includes('.')
    ? doc.storage_path.slice(doc.storage_path.lastIndexOf('.'))
    : ''
  const name = doc.title.toLowerCase().endsWith(ext.toLowerCase())
    ? doc.title
    : `${doc.title}${ext}`
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
  return true
}

export async function getDocumentUrl(id: string, path: string): Promise<string | null> {
  const logged = await supabase.rpc('log_document_download', { p_document: id })
  if (logged.error) return null
  const { data, error } = await supabase.storage.from('documents').createSignedUrl(path, 60)
  if (error) return null
  return data.signedUrl
}

/** A document made from a template keeps its text for editing later. */
export type GeneratedFields = {
  content?: string | null
  template_id?: string | null
  ref_no?: string | null
}

/** Save a company-format document to an employee's Doc Vault (next version of its type). */
export function useAttachGeneratedDocument() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: async (input: {
      employeeId: string
      docType: string
      title: string
      file: File
      content: string
      templateId?: string | null
      refNo?: string | null
    }) => {
      if (!input.title.trim()) throw new Error('Title is required')
      const path = `${input.employeeId}/${input.docType}/${crypto.randomUUID()}-${safeFileName(input.file.name)}`
      const up = await supabase.storage
        .from('documents')
        .upload(path, input.file, { upsert: false, contentType: 'application/pdf' })
      if (up.error) throw up.error
      const { error } = await supabase.from('employee_documents').insert({
        employee_id: input.employeeId,
        doc_type: input.docType,
        title: input.title.trim(),
        storage_path: path,
        uploaded_by: user?.id ?? null,
        content: input.content,
        template_id: input.templateId ?? null,
        ref_no: input.refNo?.trim() || null,
      } as never)
      if (error) {
        await supabase.storage.from('documents').remove([path])
        throw error
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['emp-documents'] }),
  })
}
