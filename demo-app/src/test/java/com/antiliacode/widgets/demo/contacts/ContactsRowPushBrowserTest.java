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
package com.antiliacode.widgets.demo.contacts;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Duration;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.openqa.selenium.By;
import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.StaleElementReferenceException;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.interactions.Actions;
import org.openqa.selenium.support.ui.WebDriverWait;

import com.antiliacode.widgets.demo.JettyTestCase;
import com.antiliacode.widgets.demo.SeleniumBrowser;

/** A row pushed to the JSON table of the {@link ContactsPage} while the user presses on its action. */
@EnabledIfSystemProperty(named = "wicket.selenium", matches = "true")
class ContactsRowPushBrowserTest extends JettyTestCase
{
	private static final By EDIT = By.cssSelector("tr[data-key] [data-dt-action='edit']");

	/** Pushes the row pressed as a message of the web socket does, and tells whether it was written again. */
	private static final String PUSH = """
		var row = arguments[0].closest('tr');
		var key = row.getAttribute('data-key');
		var table = row.closest('table[data-antilia-table]');
		var before = row.textContent;
		Wicket.Event.publish('/websocket/message', JSON.stringify({ call: 'antilia-table-rows',
			args: { id: table.id, row: { key: key, data: {} } } }));
		return Array.from(table.querySelectorAll('tr[data-key]')).some(function (each) {
			return each.getAttribute('data-key') === key && each.textContent !== before;
		});
		""";

	private WebDriver driver;

	@Override
	@AfterEach
	public void after() throws Exception
	{
		if (driver != null)
		{
			driver.quit();
		}
		super.after();
	}

	@ParameterizedTest
	@EnumSource(SeleniumBrowser.class)
	void aRowPushedWhileItsActionIsPressedKeepsTheClick(SeleniumBrowser browser)
	{
		driver = browser.newDriver(1400, 1000);
		JavascriptExecutor js = (JavascriptExecutor)driver;
		WebDriverWait wait = new WebDriverWait(driver, Duration.ofSeconds(15), Duration.ofMillis(20));
		wait.ignoring(StaleElementReferenceException.class);
		driver.get("http://localhost:" + localPort + "/address-book");
		wait.until(d -> !driver.findElements(EDIT).isEmpty());
		wait.until(d -> Boolean.TRUE.equals(js.executeScript("return document.readyState === 'complete' && " +
			"Object.keys(Wicket.channelManager.channels).length === 0;")));
		WebElement edit = driver.findElement(EDIT);
		js.executeScript("arguments[0].scrollIntoView({ block: 'center' });", edit);

		new Actions(driver).clickAndHold(edit).perform();
		assertEquals(Boolean.TRUE, js.executeScript(PUSH, edit), "the row was written again");
		new Actions(driver).release().perform();

		wait.until(d -> driver.findElements(By.cssSelector(".modal-dialog")).stream()
			.anyMatch(WebElement::isDisplayed));
	}
}
