import { mount } from '@vue/test-utils'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const post = vi.fn()
let errors = {}

vi.mock('@inertiajs/vue3', () => ({
    useForm: () => ({ email: '', password: '', errors, processing: false, post }),
}))

import Login from '../Pages/Auth/Login.vue'

describe('Auth/Login 限流提示', () => {
    beforeEach(() => {
        post.mockClear()
        errors = {}
    })

    it('email 欄位錯誤（含「操作太頻繁」）以 role=alert 報讀，且不搬動焦點', () => {
        errors = { email: '操作太頻繁，請稍後再試' }
        const wrapper = mount(Login, { attachTo: document.body })
        const input = wrapper.find('input[type="email"]').element
        input.focus()

        const alert = wrapper.find('[role="alert"]')
        expect(alert.text()).toBe('操作太頻繁，請稍後再試')
        expect(document.activeElement).toBe(input)
        wrapper.unmount()
    })

    it('Enter（form submit）與點按鈕都會送出 /login', async () => {
        const wrapper = mount(Login, { attachTo: document.body })
        await wrapper.find('input[type="email"]').setValue('a@example.com')
        await wrapper.find('input[type="password"]').setValue('secret123')

        await wrapper.find('form').trigger('submit')
        wrapper.find('button[type="submit"]').element.click()

        expect(post).toHaveBeenCalledTimes(2)
        expect(post).toHaveBeenCalledWith('/login')
        wrapper.unmount()
    })
})
