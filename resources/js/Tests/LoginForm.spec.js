import { mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { describe, it, expect, vi } from 'vitest'

vi.mock('@inertiajs/vue3', () => ({
    useForm: () => reactive({ email: '', password: '', errors: {}, processing: false, post: vi.fn() }),
}))

import Login from '../Pages/Auth/Login.vue'

describe('Auth/Login 表單可存取性', () => {
    it.each([
        ['電子信箱', 'input[type="email"]', 'username'],
        ['密碼', 'input[type="password"]', 'current-password'],
    ])('「%s」label 的 for 對應輸入框 id，label 的控制項就是該輸入框', (text, selector) => {
        const wrapper = mount(Login, { attachTo: document.body })
        const label = wrapper.findAll('label').find((l) => l.text() === text)
        const input = wrapper.find(selector)

        expect(label).toBeTruthy()
        expect(input.attributes('id')).toBeTruthy()
        expect(label.attributes('for')).toBe(input.attributes('id'))

        // 瀏覽器點 label 會把焦點交給 label.control（jsdom 不實作這個聚焦動作）
        expect(label.element.control).toBe(input.element)
        wrapper.unmount()
    })

    it.each([
        ['email', 'username', 'input[type="email"]'],
        ['密碼', 'current-password', 'input[type="password"]'],
    ])('%s 輸入框的 autocomplete 為 %s', (_name, expected, selector) => {
        const wrapper = mount(Login)
        expect(wrapper.find(selector).attributes('autocomplete')).toBe(expected)
    })
})
