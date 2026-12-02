/*
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package com.antiliacode.widgets.demo.account;

/**
 * What an account may do, see {@link Accounts}.
 */
public enum Role
{
	/**
	 * Nobody's any more: the account everybody shared while the demos were private (#174), whose
	 * sign-ins the visits of then still count.
	 */
	USER,

	/** Sees the administration. */
	ADMIN
}
