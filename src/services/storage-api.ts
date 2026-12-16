import { supabase } from '../lib/supabase';

type StorageBucket = 'avatars' | 'patient-photos' | 'signatures' | 'documents' | 'clinical-files';

export const storageApi = {
    /**
     * Upload a file to Supabase Storage
     * @param bucket The bucket name
     * @param path The file path (e.g., 'user-123.jpg')
     * @param file The file object
     */
    async uploadFile(bucket: StorageBucket, path: string, file: File): Promise<string> {
        const { data, error } = await supabase.storage
            .from(bucket)
            .upload(path, file, {
                cacheControl: '3600',
                upsert: true
            });

        if (error) throw error;

        // Return publicly accessible URL
        const { data: { publicUrl } } = supabase.storage
            .from(bucket)
            .getPublicUrl(path);

        return publicUrl;
    },

    /**
     * Upload a Base64 string (often from camera or canvas)
     * @param bucket The bucket name
     * @param path The file path/name
     * @param base64Data The base64 string (data:image/...)
     */
    async uploadBase64(bucket: StorageBucket, path: string, base64Data: string): Promise<string> {
        try {
            const base64Part = base64Data.split(',')[1] || base64Data;
            const buffer = Uint8Array.from(atob(base64Part), c => c.charCodeAt(0));
            const blob = new Blob([buffer], { type: 'image/jpeg' });

            const { data, error } = await supabase.storage
                .from(bucket)
                .upload(path, blob, {
                    contentType: 'image/jpeg',
                    upsert: true
                });

            if (error) {
                console.warn('Storage upload warning, using base64 fallback:', error.message);
                return base64Data;
            }

            const { data: { publicUrl } } = supabase.storage
                .from(bucket)
                .getPublicUrl(path);

            return publicUrl || base64Data;
        } catch (err) {
            console.warn('Storage upload failed, using base64 fallback:', err);
            return base64Data;
        }
    },

    async uploadAvatar(file: File, userId: string): Promise<string> {
        const fileExt = file.name.split('.').pop() || 'jpg';
        const filePath = `user_${userId}_${Date.now()}.${fileExt}`;
        return this.uploadFile('avatars', filePath, file);
    },

    async uploadPatientDocument(file: File, patientId: string): Promise<{ filePath: string; publicUrl: string }> {
        const safeName = file.name
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-zA-Z0-9._-]/g, '_')
            .slice(0, 80);
        const filePath = `patients/${patientId}/${Date.now()}_${safeName || 'documento'}`;
        const publicUrl = await this.uploadFile('documents', filePath, file);
        return { filePath, publicUrl };
    },

    async getSignedDocumentUrl(filePath: string, expiresInSeconds = 3600): Promise<string> {
        const { data, error } = await supabase.storage
            .from('documents')
            .createSignedUrl(filePath, expiresInSeconds);

        if (!error && data?.signedUrl) {
            return data.signedUrl;
        }

        const { data: pub } = supabase.storage
            .from('documents')
            .getPublicUrl(filePath);

        return pub.publicUrl;
    },

    async deleteFile(bucket: StorageBucket, filePath: string): Promise<void> {
        if (!filePath) return;
        const { error } = await supabase.storage
            .from(bucket)
            .remove([filePath]);
        if (error) {
            console.warn('Erro ao remover arquivo do storage:', error.message);
        }
    }
};
