import { mount } from '@vue/test-utils'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import ReportModal from '../Components/ReportModal.vue'

vi.mock('axios', () => ({
    default: { post: vi.fn().mockResolvedValue({ data: { ok: true } }) },
}))

import axios from 'axios'

function overlay() {
    return document.querySelector('[data-testid="report-overlay"]')
}

describe('ReportModal', () => {
    let wrapper

    beforeEach(() => {
        vi.clearAllMocks()
    })

    afterEach(() => {
        wrapper?.unmount()
    })

    it('modal hidden initially', async () => {
        wrapper = mount(ReportModal, { props: { songId: 1 }, attachTo: document.body })
        expect(overlay()).toBeNull()
    })

    it('opens modal on button click', async () => {
        wrapper = mount(ReportModal, { props: { songId: 1 }, attachTo: document.body })
        await wrapper.find('[data-testid="report-btn"]').trigger('click')
        expect(overlay()).not.toBeNull()
    })

    it('shows error when submitting without selecting type', async () => {
        wrapper = mount(ReportModal, { props: { songId: 1 }, attachTo: document.body })
        await wrapper.find('[data-testid="report-btn"]').trigger('click')
        overlay().querySelector('[data-testid="report-submit"]').click()
        await wrapper.vm.$nextTick()
        expect(overlay().querySelector('[data-testid="report-error"]')).not.toBeNull()
        expect(axios.post).not.toHaveBeenCalled()
    })

    it('shows error when other selected without note', async () => {
        wrapper = mount(ReportModal, { props: { songId: 1 }, attachTo: document.body })
        await wrapper.find('[data-testid="report-btn"]').trigger('click')
        overlay().querySelector('[data-testid="report-type-other"]').click()
        await wrapper.vm.$nextTick()
        overlay().querySelector('[data-testid="report-submit"]').click()
        await wrapper.vm.$nextTick()
        expect(overlay().querySelector('[data-testid="report-error"]')).not.toBeNull()
    })

    it('submits successfully and shows thanks', async () => {
        wrapper = mount(ReportModal, { props: { songId: 1 }, attachTo: document.body })
        await wrapper.find('[data-testid="report-btn"]').trigger('click')
        overlay().querySelector('[data-testid="report-type-lyrics_timing"]').click()
        await wrapper.vm.$nextTick()
        overlay().querySelector('[data-testid="report-submit"]').click()
        await wrapper.vm.$nextTick()
        await new Promise(r => setTimeout(r, 10))
        await wrapper.vm.$nextTick()
        expect(axios.post).toHaveBeenCalledWith('/api/songs/1/reports', {
            report_type: 'lyrics_timing',
            note: null,
        })
        expect(overlay().querySelector('[data-testid="report-thanks"]')).not.toBeNull()
    })

    it('shows time fields only for lyrics_missing type', async () => {
        wrapper = mount(ReportModal, { props: { songId: 1 }, attachTo: document.body })
        await wrapper.find('[data-testid="report-btn"]').trigger('click')
        expect(overlay().querySelector('[data-testid="report-time-from"]')).toBeNull()
        overlay().querySelector('[data-testid="report-type-lyrics_missing"]').click()
        await wrapper.vm.$nextTick()
        expect(overlay().querySelector('[data-testid="report-time-from"]')).not.toBeNull()
    })

    // 大字體手機：欄位變高時送出鈕仍要在視線內，不用一路捲到底才看得到
    it('表單欄位是獨立捲動區，送出鈕在捲動區之外', async () => {
        wrapper = mount(ReportModal, { props: { songId: 1 }, attachTo: document.body })
        await wrapper.find('[data-testid="report-btn"]').trigger('click')

        const fields = overlay().querySelector('[data-testid="report-fields"]')
        const submit = overlay().querySelector('[data-testid="report-submit"]')

        expect(fields).not.toBeNull()
        expect(fields.className).toContain('overflow-y-auto')
        expect(fields.className).toContain('min-h-0')
        expect(fields.contains(submit)).toBe(false)
    })

    async function submitWithRejection(error) {
        axios.post.mockRejectedValueOnce(error)
        wrapper = mount(ReportModal, { props: { songId: 1 }, attachTo: document.body })
        await wrapper.find('[data-testid="report-btn"]').trigger('click')
        overlay().querySelector('[data-testid="report-type-lyrics_timing"]').click()
        await wrapper.vm.$nextTick()
        overlay().querySelector('[data-testid="report-submit"]').click()
        await new Promise(r => setTimeout(r, 10))
        await wrapper.vm.$nextTick()
    }

    it('429 時顯示「操作太頻繁，請稍後再試」，以 role=alert 報讀，焦點回到送出鈕', async () => {
        await submitWithRejection({ response: { status: 429 } })

        const err = overlay().querySelector('[data-testid="report-error"]')
        expect(err.textContent).toBe('操作太頻繁，請稍後再試')
        expect(err.getAttribute('role')).toBe('alert')
        expect(document.activeElement).toBe(overlay().querySelector('[data-testid="report-submit"]'))
    })

    it('其他錯誤碼與網路錯誤維持「送出失敗，請稍後再試」', async () => {
        await submitWithRejection({ response: { status: 500 } })
        expect(overlay().querySelector('[data-testid="report-error"]').textContent).toBe('送出失敗，請稍後再試')
        wrapper.unmount()

        await submitWithRejection(new Error('Network Error'))
        expect(overlay().querySelector('[data-testid="report-error"]').textContent).toBe('送出失敗，請稍後再試')
    })

    async function openAndPick() {
        wrapper = mount(ReportModal, { props: { songId: 1 }, attachTo: document.body })
        await wrapper.find('[data-testid="report-btn"]').trigger('click')
        overlay().querySelector('[data-testid="report-type-lyrics_timing"]').click()
        await wrapper.vm.$nextTick()
    }

    const settle = async () => {
        await new Promise(r => setTimeout(r, 10))
        await wrapper.vm.$nextTick()
    }

    // 真實按鍵（user-event 依瀏覽器的隱含送出規則模擬）：文字欄位 Enter 送出、textarea Enter 只換行
    it('在時間欄位按 Enter 會送出回報；點送出鈕也會送出', async () => {
        const user = userEvent.setup()
        wrapper = mount(ReportModal, { props: { songId: 1 }, attachTo: document.body })
        await wrapper.find('[data-testid="report-btn"]').trigger('click')
        await user.click(overlay().querySelector('[data-testid="report-type-lyrics_missing"]'))
        await user.click(overlay().querySelector('[data-testid="report-time-from"]'))
        await user.keyboard('0:10{Enter}')
        await settle()
        expect(axios.post).toHaveBeenCalledTimes(1)
        wrapper.unmount()

        vi.clearAllMocks()
        await openAndPick()
        await user.click(overlay().querySelector('[data-testid="report-submit"]'))
        await settle()
        expect(axios.post).toHaveBeenCalledTimes(1)
    })

    it('在備註 textarea 按 Enter 只換行，不送出', async () => {
        const user = userEvent.setup()
        await openAndPick()
        await user.click(overlay().querySelector('[data-testid="report-note"]'))
        await user.keyboard('第一行{Enter}第二行')
        await settle()
        expect(axios.post).not.toHaveBeenCalled()
        expect(overlay().querySelector('[data-testid="report-note"]').value).toBe('第一行\n第二行')
    })

    it('Enter 送出遇到 429：顯示提示且焦點回到送出鈕', async () => {
        axios.post.mockRejectedValueOnce({ response: { status: 429 } })
        const user = userEvent.setup()
        wrapper = mount(ReportModal, { props: { songId: 1 }, attachTo: document.body })
        await wrapper.find('[data-testid="report-btn"]').trigger('click')
        await user.click(overlay().querySelector('[data-testid="report-type-lyrics_missing"]'))
        await user.click(overlay().querySelector('[data-testid="report-time-from"]'))
        await user.keyboard('{Enter}')
        await settle()

        expect(overlay().querySelector('[data-testid="report-error"]').textContent).toBe('操作太頻繁，請稍後再試')
        expect(document.activeElement).toBe(overlay().querySelector('[data-testid="report-submit"]'))
    })

    it('送出成功：送出鈕被感謝畫面取代，焦點移到 role=status 的感謝訊息', async () => {
        await openAndPick()
        overlay().querySelector('[data-testid="report-submit"]').click()
        await settle()

        const thanks = overlay().querySelector('[data-testid="report-thanks"]')
        expect(thanks.getAttribute('role')).toBe('status')
        expect(document.activeElement).toBe(thanks)
    })
})
